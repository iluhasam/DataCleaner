import type { FastifyInstance } from "fastify";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { magicLinks, users } from "@adc/db";
import { db } from "../clients";
import { env } from "../env";
import { emailIsDevLog, emailSender } from "../auth/email";
import { getSession } from "../auth/guard";
import {
  hashToken,
  newMagicToken,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  signSession,
} from "../auth/tokens";

const RequestBody = z.object({ email: z.string().email() });
const VerifyBody = z.object({ token: z.string().min(10) });

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // Request a magic link.
  app.post("/auth/request", async (req, reply) => {
    const parsed = RequestBody.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Неверный email." });
    const email = parsed.data.email.trim().toLowerCase();

    // Ensure a user record exists.
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!existing[0]) await db.insert(users).values({ email });

    const { token, hash } = newMagicToken();
    const expiresAt = new Date(Date.now() + env.MAGIC_LINK_TTL_MIN * 60_000);
    await db.insert(magicLinks).values({ email, tokenHash: hash, expiresAt });

    const link = `${env.WEB_URL}/auth?token=${token}`;
    await emailSender.send({
      to: email,
      subject: "Вход в AI Data Cleaner",
      text: `Ссылка для входа (действует ${env.MAGIC_LINK_TTL_MIN} мин):\n${link}`,
    });

    // In dev-log mode we return the link so login works without a real mailbox.
    return reply.send({ sent: true, devLink: emailIsDevLog ? link : undefined });
  });

  // Verify a magic link → issue a session cookie.
  app.post("/auth/verify", async (req, reply) => {
    const parsed = VerifyBody.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Неверный токен." });

    const hash = hashToken(parsed.data.token);
    const rows = await db
      .select()
      .from(magicLinks)
      .where(and(eq(magicLinks.tokenHash, hash), isNull(magicLinks.usedAt), gt(magicLinks.expiresAt, new Date())))
      .limit(1);
    const link = rows[0];
    if (!link) return reply.status(400).send({ error: "Ссылка недействительна или истекла." });

    await db.update(magicLinks).set({ usedAt: new Date() }).where(eq(magicLinks.id, link.id));

    const userRows = await db.select().from(users).where(eq(users.email, link.email)).limit(1);
    const user = userRows[0];
    if (!user) return reply.status(400).send({ error: "Пользователь не найден." });

    const session = signSession({ userId: user.id, email: user.email });
    reply.setCookie(SESSION_COOKIE, session, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SEC,
      secure: env.NODE_ENV === "production",
    });
    return reply.send({ user: { id: user.id, email: user.email, plan: user.plan } });
  });

  // Current session.
  app.get("/auth/me", async (req, reply) => {
    const session = getSession(req);
    if (!session) return reply.status(401).send({ error: "Не авторизован." });
    const rows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
    const user = rows[0];
    if (!user) return reply.status(401).send({ error: "Не авторизован." });
    return reply.send({ user: { id: user.id, email: user.email, plan: user.plan } });
  });

  app.post("/auth/logout", async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.send({ ok: true });
  });
}
