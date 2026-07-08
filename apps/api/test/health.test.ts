import { describe, expect, it, vi } from "vitest";

// Stub shared clients so the smoke test needs no live services in CI.
vi.mock("../src/clients", () => ({
  sql: Object.assign(async () => [{ "?column?": 1 }], {}),
  db: {},
  storage: {},
  parseQueue: { add: async () => undefined },
  detectQueue: { add: async () => undefined },
  exportQueue: { add: async () => undefined },
  PARSE_QUEUE: "parse",
  DETECT_QUEUE: "detect",
  EXPORT_QUEUE: "export",
}));
vi.mock("../src/redis/client", () => ({
  redis: { ping: async () => "PONG" },
}));

describe("GET /health", () => {
  it("returns ok with both services up", async () => {
    const { buildApp } = await import("../src/app");
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.services).toEqual({ postgres: true, redis: true });
    await app.close();
  });
});
