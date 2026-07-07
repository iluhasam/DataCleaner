import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { env } from "./env";
import { healthRoutes } from "./routes/health";

/**
 * Builds the Fastify instance without listening — so tests can use `app.inject`.
 */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // PII guard: request logging never serialises bodies. Only method/url/status.
      transport:
        env.NODE_ENV === "development" ? { target: "pino-pretty" } : undefined,
    },
  });

  await app.register(cors, { origin: true });
  await app.register(healthRoutes);

  return app;
}
