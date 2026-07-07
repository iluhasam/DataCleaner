import { Redis } from "ioredis";
import { env } from "../env";

/**
 * Shared Redis connection for health checks (and, later, enqueueing jobs).
 * `lazyConnect` keeps boot from hard-failing if Redis is briefly unavailable;
 * the health check surfaces the real state.
 */
export const redis = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  lazyConnect: true,
  maxRetriesPerRequest: 2,
});
