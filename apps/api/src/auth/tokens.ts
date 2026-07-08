import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../env";

export const SESSION_COOKIE = "adc_session";
const SESSION_TTL_DAYS = 30;

export interface SessionClaims {
  userId: string;
  email: string;
}

/** Random URL-safe magic-link token; only its hash is stored. */
export function newMagicToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function signSession(claims: SessionClaims): string {
  return jwt.sign(claims, env.AUTH_JWT_SECRET, { expiresIn: `${SESSION_TTL_DAYS}d` });
}

export function verifySession(token: string): SessionClaims | null {
  try {
    const decoded = jwt.verify(token, env.AUTH_JWT_SECRET);
    if (typeof decoded === "object" && decoded && "userId" in decoded && "email" in decoded) {
      return { userId: String(decoded.userId), email: String(decoded.email) };
    }
    return null;
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE_SEC = SESSION_TTL_DAYS * 24 * 60 * 60;
