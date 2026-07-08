import type { FastifyReply, FastifyRequest } from "fastify";
import { SESSION_COOKIE, verifySession, type SessionClaims } from "./tokens";

declare module "fastify" {
  interface FastifyRequest {
    user?: SessionClaims;
  }
}

export function getSession(req: FastifyRequest): SessionClaims | null {
  const token = req.cookies?.[SESSION_COOKIE];
  return token ? verifySession(token) : null;
}

/** preHandler: rejects unauthenticated requests and attaches `req.user`. */
export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const session = getSession(req);
  if (!session) {
    await reply.status(401).send({ error: "Требуется вход." });
    return;
  }
  req.user = session;
}
