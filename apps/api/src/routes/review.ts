import type { FastifyInstance } from "fastify";
import { and, asc, eq, sql } from "drizzle-orm";
import { diffs, files, issues } from "@adc/db";
import { getObjectStream } from "@adc/storage";
import {
  DiffReviewRequest,
  type Diff,
  type DiffReviewResponse,
  type ExportInfo,
  type IssueGroup,
  type IssueSummary,
} from "@adc/shared";
import { db, storage, exportQueue } from "../clients";

const SEVERITY_RANK: Record<string, number> = { error: 0, warning: 1, info: 2 };
const AUTO_ACCEPT_MIN_CONFIDENCE = 0.95;

export async function reviewRoutes(app: FastifyInstance): Promise<void> {
  // Ownership: every route here is /files/:id/… — reject files the caller doesn't own.
  app.addHook("preHandler", async (req, reply) => {
    const id = (req.params as { id?: string }).id;
    if (!id) return;
    const owned = await db
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.id, id), eq(files.userId, req.user!.userId)))
      .limit(1);
    if (!owned[0]) await reply.status(404).send({ error: "Файл не найден." });
  });

  // ── Grouped summary ("summary first" UX) ──
  app.get("/files/:id/issues", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    const issueGroups = await db
      .select({
        detector: issues.detector,
        code: issues.code,
        severity: issues.severity,
        count: sql<number>`count(*)::int`,
      })
      .from(issues)
      .where(eq(issues.fileId, id))
      .groupBy(issues.detector, issues.code, issues.severity);

    const diffAgg = await db
      .select({
        detector: diffs.detector,
        code: diffs.code,
        fixable: sql<number>`count(*)::int`,
        minConf: sql<number>`min(${diffs.confidence})`,
        examples: sql<
          string[] | null
        >`(array_agg(${diffs.oldValue}) filter (where ${diffs.oldValue} is not null))[1:3]`,
      })
      .from(diffs)
      .where(eq(diffs.fileId, id))
      .groupBy(diffs.detector, diffs.code);
    const diffByKey = new Map(diffAgg.map((d) => [`${d.detector}:${d.code}`, d]));

    const groups: IssueGroup[] = issueGroups
      .map((g) => {
        const d = diffByKey.get(`${g.detector}:${g.code}`);
        const fixableCount = d?.fixable ?? 0;
        return {
          detector: g.detector,
          code: g.code,
          severity: g.severity,
          count: g.count,
          fixableCount,
          autoAcceptable: fixableCount > 0 && (d?.minConf ?? 0) >= AUTO_ACCEPT_MIN_CONFIDENCE,
          examples: (d?.examples ?? []).filter((v): v is string => v !== null).slice(0, 3),
        };
      })
      .sort((a, b) => SEVERITY_RANK[a.severity]! - SEVERITY_RANK[b.severity]! || b.count - a.count);

    const totalDiffsRes = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(diffs)
      .where(eq(diffs.fileId, id));
    const acceptedDiffsRes = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(diffs)
      .where(and(eq(diffs.fileId, id), eq(diffs.status, "accepted")));

    const body: IssueSummary = {
      fileId: id,
      totalIssues: groups.reduce((n, g) => n + g.count, 0),
      totalDiffs: totalDiffsRes[0]?.n ?? 0,
      acceptedDiffs: acceptedDiffsRes[0]?.n ?? 0,
      groups,
    };
    return reply.send(body);
  });

  // ── Diff list (detail view / highlighting) ──
  app.get("/files/:id/diffs", async (req, reply) => {
    const { id } = req.params as { id: string };
    const q = req.query as { detector?: string; code?: string; status?: string; limit?: string };
    const limit = Math.min(Number(q.limit ?? 200), 1000);

    const conds = [eq(diffs.fileId, id)];
    if (q.detector) conds.push(eq(diffs.detector, q.detector));
    if (q.code) conds.push(eq(diffs.code, q.code));
    if (q.status === "proposed" || q.status === "accepted" || q.status === "rejected") {
      conds.push(eq(diffs.status, q.status));
    }

    const rows = await db
      .select()
      .from(diffs)
      .where(and(...conds))
      .orderBy(asc(diffs.rowId))
      .limit(limit);

    const body: Diff[] = rows.map((r) => ({
      id: r.id,
      fileId: r.fileId,
      rowId: r.rowId,
      column: r.column,
      kind: r.kind,
      oldValue: r.oldValue,
      newValue: r.newValue,
      detector: r.detector,
      confidence: r.confidence,
      reasoning: r.reasoning,
      status: r.status,
    }));
    return reply.send(body);
  });

  // ── Accept / reject (single or by group, with auto-accept gate) ──
  app.patch("/files/:id/diffs", async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = DiffReviewRequest.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Неверный запрос." });
    const { action, diffId, group } = parsed.data;
    const newStatus = action === "accept" ? "accepted" : "rejected";

    if (diffId) {
      const updated = await db
        .update(diffs)
        .set({ status: newStatus })
        .where(and(eq(diffs.fileId, id), eq(diffs.id, diffId)))
        .returning({ id: diffs.id });
      const body: DiffReviewResponse = { updated: updated.length, status: newStatus };
      return reply.send(body);
    }

    if (group) {
      const groupCond = and(
        eq(diffs.fileId, id),
        eq(diffs.detector, group.detector),
        eq(diffs.code, group.code),
      );
      // Gate: bulk accept only for deterministic, high-confidence fixes.
      if (action === "accept") {
        const minConfRes = await db
          .select({ minConf: sql<number>`coalesce(min(${diffs.confidence}), 0)` })
          .from(diffs)
          .where(and(groupCond, eq(diffs.status, "proposed")));
        const minConf = minConfRes[0]?.minConf ?? 0;
        if (minConf < AUTO_ACCEPT_MIN_CONFIDENCE) {
          return reply
            .status(400)
            .send({ error: "Массовое принятие доступно только для уверенности ≥ 0.95." });
        }
      }
      const updated = await db
        .update(diffs)
        .set({ status: newStatus })
        .where(action === "accept" ? and(groupCond, eq(diffs.status, "proposed")) : groupCond)
        .returning({ id: diffs.id });
      const body: DiffReviewResponse = { updated: updated.length, status: newStatus };
      return reply.send(body);
    }

    return reply.status(400).send({ error: "Укажите diffId или group." });
  });

  // ── Export: apply accepted diffs → clean file + report ──
  app.post("/files/:id/export", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    await db.update(files).set({ exportStatus: "running" }).where(eq(files.id, id));
    await exportQueue.add("export", { fileId: id }, { attempts: 2, backoff: { type: "fixed", delay: 1500 } });
    return reply.status(202).send({ status: "running" });
  });

  app.get("/files/:id/export", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });
    const body: ExportInfo = {
      status: file.exportStatus,
      cleanFileKey: file.cleanFileKey,
      reportKey: file.reportKey,
      failureReason: file.exportFailureReason,
    };
    return reply.send(body);
  });

  // ── Download the produced artifacts (proxied from object storage) ──
  app.get("/files/:id/download", async (req, reply) => {
    const { id } = req.params as { id: string };
    const which = (req.query as { which?: string }).which;
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    const key = which === "report" ? file.reportKey : file.cleanFileKey;
    if (!key) return reply.status(409).send({ error: "Экспорт ещё не готов." });

    const isReport = which === "report";
    const filename = isReport ? "report.xlsx" : "clean.csv";
    const contentType = isReport
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/csv; charset=utf-8";

    const stream = await getObjectStream(storage, key);
    reply.header("Content-Type", contentType);
    reply.header("Content-Disposition", `attachment; filename="${filename}"`);
    return reply.send(stream);
  });
}
