/**
 * One-time invitation tokens (ADR-003). 32 random bytes, base64url-encoded,
 * are emailed; only the SHA-256 hex digest is stored, so a database reader
 * cannot use a pending invitation.
 */
import { createHash, randomBytes } from "node:crypto";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface IssuedToken {
  /** Goes in the emailed link only; never stored or logged. */
  readonly token: string;
  readonly hash: string;
}

export function issueToken(): IssuedToken {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Rejects anything that could not have been issued, before any lookup. */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}
