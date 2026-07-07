import type { FastifyInstance } from "fastify";
import type { HealthResponse } from "@adc/shared";
import { sql } from "../db/client";
import { redis } from "../redis/client";

const startedAt = Date.now();
const VERSION = process.env.npm_package_version ?? "0.0.1";

async function checkPostgres(): Promise<boolean> {
  try {
    await sql`select 1`;
    return true;
  } catch {
    return false;
  }
}

async function checkRedis(): Promise<boolean> {
  try {
    const pong = await redis.ping();
    return pong === "PONG";
  } catch {
    return false;
  }
}

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async (_req, reply) => {
    const [postgres, redisOk] = await Promise.all([checkPostgres(), checkRedis()]);
    const allOk = postgres && redisOk;

    const body: HealthResponse = {
      status: allOk ? "ok" : "degraded",
      services: { postgres, redis: redisOk },
      version: VERSION,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    };

    // 200 when healthy, 503 when any dependency is down (for orchestrators).
    return reply.status(allOk ? 200 : 503).send(body);
  });
}
