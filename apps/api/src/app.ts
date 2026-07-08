import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { env } from "./env";
import { requireAuth } from "./auth/guard";
import { healthRoutes } from "./routes/health";
import { authRoutes } from "./routes/auth";
import { fileRoutes } from "./routes/files";
import { reviewRoutes } from "./routes/review";
import { questionRoutes } from "./routes/questions";

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB (MVP cap)

/** Builds the Fastify instance without listening — so tests can use `app.inject`. */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // PII guard: never serialise request/response bodies (they hold cell values).
      transport: env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
    },
  });

  await app.register(cors, { origin: env.WEB_URL, credentials: true });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

  // Public routes.
  await app.register(healthRoutes);
  await app.register(authRoutes);

  // Authenticated routes (session required, ownership enforced inside).
  await app.register(async (protectedApp) => {
    protectedApp.addHook("preHandler", requireAuth);
    await protectedApp.register(fileRoutes);
    await protectedApp.register(reviewRoutes);
    await protectedApp.register(questionRoutes);
  });

  return app;
}

export { MAX_UPLOAD_BYTES };
