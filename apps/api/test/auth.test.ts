import { describe, expect, it, vi } from "vitest";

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
vi.mock("../src/redis/client", () => ({ redis: { ping: async () => "PONG" } }));

describe("session tokens", () => {
  it("round-trips a signed session", async () => {
    const { signSession, verifySession } = await import("../src/auth/tokens");
    const token = signSession({ userId: "u1", email: "a@b.com" });
    expect(verifySession(token)).toEqual({ userId: "u1", email: "a@b.com" });
  });

  it("rejects a tampered/invalid token", async () => {
    const { verifySession } = await import("../src/auth/tokens");
    expect(verifySession("not.a.jwt")).toBeNull();
  });

  it("hashes magic tokens deterministically", async () => {
    const { newMagicToken, hashToken } = await import("../src/auth/tokens");
    const { token, hash } = newMagicToken();
    expect(hashToken(token)).toBe(hash);
  });
});

describe("auth gating", () => {
  it("rejects protected routes without a session (401)", async () => {
    const { buildApp } = await import("../src/app");
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/files/00000000-0000-0000-0000-000000000000/profile" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});
