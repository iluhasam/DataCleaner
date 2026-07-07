import { z } from "zod";

/** Contract for GET /health — consumed by the web app's status page. */
export const HealthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  services: z.object({
    postgres: z.boolean(),
    redis: z.boolean(),
  }),
  version: z.string(),
  uptimeSeconds: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
