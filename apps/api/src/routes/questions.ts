import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { columnAnswers, columnQuestions, files } from "@adc/db";
import { AnswerRequest, type FileQuestions } from "@adc/shared";
import { db, detectQueue } from "../clients";

export async function questionRoutes(app: FastifyInstance): Promise<void> {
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

  // Open questions + current answers/settings for a file.
  app.get("/files/:id/questions", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    const qs = await db
      .select()
      .from(columnQuestions)
      .where(eq(columnQuestions.fileId, id))
      .orderBy(asc(columnQuestions.column));
    const as = await db.select().from(columnAnswers).where(eq(columnAnswers.fileId, id));

    const body: FileQuestions = {
      questions: qs.map((q) => ({
        detector: q.detector,
        column: q.column,
        code: q.code,
        prompt: q.prompt,
        options: q.options,
      })),
      answers: as.map((a) => ({ column: a.column, code: a.code, value: a.value })),
    };
    return reply.send(body);
  });

  // Record an answer / setting, then re-run detection with it.
  app.post("/files/:id/answers", async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = AnswerRequest.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Неверный ответ." });
    const { column, code, value } = parsed.data;

    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });

    // Upsert (column, code) for this file.
    const existing = await db
      .select({ id: columnAnswers.id })
      .from(columnAnswers)
      .where(
        and(
          eq(columnAnswers.fileId, id),
          eq(columnAnswers.column, column),
          eq(columnAnswers.code, code),
        ),
      );
    if (existing[0]) {
      await db.update(columnAnswers).set({ value }).where(eq(columnAnswers.id, existing[0].id));
    } else {
      await db.insert(columnAnswers).values({ fileId: id, column, code, value });
    }

    await detectQueue.add("detect", { fileId: id }, { attempts: 2, backoff: { type: "fixed", delay: 1500 } });
    return reply.status(202).send({ status: "redetecting" });
  });

  // Re-run detection without a new answer (e.g. after clearing a key).
  app.post("/files/:id/redetect", async (req, reply) => {
    const { id } = req.params as { id: string };
    const file = await db.query.files.findFirst({ where: eq(files.id, id) });
    if (!file) return reply.status(404).send({ error: "Файл не найден." });
    await detectQueue.add("detect", { fileId: id }, { attempts: 2, backoff: { type: "fixed", delay: 1500 } });
    return reply.status(202).send({ status: "redetecting" });
  });
}
