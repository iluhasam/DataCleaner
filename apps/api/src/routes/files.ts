import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { fileColumns, files, jobs, users } from "@adc/db";
import { putStream, readNdjsonPage } from "@adc/storage";
import {
  ConsentRequest,
  type FileFormat,
  type FileProfile,
  type JobProgress,
  type RowsPage,
  type UploadResponse,
} from "@adc/shared";
import { db, storage, parseQueue, detectQueue } from "../clients";

const EXT_TO_FORMAT: Record<string, FileFormat> = { csv: "csv", xlsx: "xlsx" };
const FREE_FILES_PER_MONTH = 3;

function startOfMonth(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

const RowsQuery = z.object({
  offset: z.coerce.number().int().nonnegative().default(0),
  limit: z.coerce.number().int().positive().max(500).default(100),
});

function formatFromName(filename: string): FileFormat | null {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_FORMAT[ext] ?? null;
}

export async function fileRoutes(app: FastifyInstance): Promise<void> {
  // ── Upload: stream to object storage, enqueue parse. Heavy work is the worker's. ──
  app.post("/files", async (req, reply) => {
    const data = await req.file();
    if (!data) {
      return reply.status(400).send({ error: "Файл не приложен." });
    }
    const format = formatFromName(data.filename);
    if (!format) {
      return reply.status(400).send({ error: "Поддерживаются только файлы .csv и .xlsx." });
    }

    const buffer = await data.toBuffer();
    if (data.file.truncated) {
      return reply.status(413).send({ error: "Файл больше 20 МБ — лимит MVP." });
    }

    const userId = req.user!.userId;
    // Free-tier limit: 3 files per calendar month.
    const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if ((userRows[0]?.plan ?? "free") === "free") {
      const countRes = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(files)
        .where(and(eq(files.userId, userId), gte(files.createdAt, startOfMonth())));
      if ((countRes[0]?.n ?? 0) >= FREE_FILES_PER_MONTH) {
        return reply
          .status(402)
          .send({ error: `Free-тариф: ${FREE_FILES_PER_MONTH} файла в месяц. Обновите тариф.` });
      }
    }

    const jobId = randomUUID();
    const fileId = randomUUID();
    const sourceKey = `source/${fileId}.${format}`;

    await putStream(storage, sourceKey, buffer, data.mimetype);

    await db.insert(jobs).values({ id: jobId, userId, fileId, status: "pending", stage: "upload" });
    await db.insert(files).values({
      id: fileId,
      userId,
      jobId,
      originalFilename: data.filename,
      format,
      sizeBytes: buffer.byteLength,
      sourceKey,
    });

    await parseQueue.add("parse", { jobId, fileId }, { attempts: 3, backoff: { type: "exponential", delay: 2000 } });

    const body: UploadResponse = { jobId, fileId };
    // Log ids only — never filename contents or cell data.
    req.log.info({ jobId, fileId, format }, "file uploaded, parse enqueued");
    return reply.status(202).send(body);
  });

  // ── Job progress (polled by the UI). ──
  app.get("/jobs/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const row = await db.query.jobs.findFirst({ where: and(eq(jobs.id, id), eq(jobs.userId, req.user!.userId)) });
    if (!row) return reply.status(404).send({ error: "Задача не найдена." });

    const body: JobProgress = {
      jobId: row.id,
      fileId: row.fileId,
      status: row.status,
      stage: row.stage,
      processedRows: row.processedRows,
      totalRows: row.totalRows,
      failureReason: row.failureReason,
    };
    return reply.send(body);
  });

  // ── File profile: columns, types, samples, warnings. ──
  app.get("/files/:id/profile", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: and(eq(files.id, id), eq(files.userId, req.user!.userId)) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    const cols = await db
      .select()
      .from(fileColumns)
      .where(eq(fileColumns.fileId, id))
      .orderBy(asc(fileColumns.position));

    const body: FileProfile = {
      file: {
        id: file.id,
        jobId: file.jobId,
        originalFilename: file.originalFilename,
        format: file.format,
        sizeBytes: file.sizeBytes,
        encoding: file.encoding,
        delimiter: file.delimiter,
        sheetName: file.sheetName,
        headerRowIndex: file.headerRowIndex,
        rowCount: file.rowCount,
        warnings: file.warnings,
        llmConsent: file.llmConsent,
        llmStatus: file.llmStatus,
        llmTokensUsed: file.llmTokensUsed,
        createdAt: file.createdAt.toISOString(),
      },
      columns: cols.map((c) => ({
        position: c.position,
        name: c.name,
        inferredType: c.inferredType,
        sampleValues: c.sampleValues,
        nonEmptyCount: c.nonEmptyCount,
        semanticType: c.semanticType,
      })),
    };
    return reply.send(body);
  });

  // ── LLM consent: toggle the AI layer, then re-run detection (which runs LLM). ──
  app.post("/files/:id/consent", async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = ConsentRequest.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Неверный запрос." });

    const file = await db.query.files.findFirst({ where: and(eq(files.id, id), eq(files.userId, req.user!.userId)) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    await db
      .update(files)
      .set({ llmConsent: parsed.data.consent, llmStatus: parsed.data.consent ? "running" : "idle" })
      .where(eq(files.id, id));
    await detectQueue.add("detect", { fileId: id }, { attempts: 2, backoff: { type: "fixed", delay: 1500 } });
    return reply.status(202).send({ status: "ok" });
  });

  // ── Paged rows for the virtualized table (range-GET over NDJSON). ──
  app.get("/files/:id/rows", async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = RowsQuery.safeParse(req.query);
    if (!parsed.success) return reply.status(400).send({ error: "Неверные параметры пагинации." });
    const { offset, limit } = parsed.data;

    const file = await db.query.files.findFirst({ where: and(eq(files.id, id), eq(files.userId, req.user!.userId)) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    const total = file.rowCount ?? 0;
    const rows =
      file.parsedKey === null
        ? []
        : await readNdjsonPage(storage, file.parsedKey, {
            offset,
            limit,
            checkpoints: file.indexCheckpoints,
            totalRows: total,
          });

    const body: RowsPage = { rows, offset, limit, total };
    return reply.send(body);
  });
}
