/**
 * Input rules shared by the sign-in, invitation and administration flows.
 * The database enforces the same limits; checking here first gives people a
 * clear message instead of a constraint error.
 */
import type { LegalRole } from "../db/schema";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../auth/policy";
import { combinesAdministratorAndAttorney, isLegalRole } from "./roles";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CONTROL_CHARACTERS = /\p{Cc}/u;

/** Lowercase, trimmed address, or null when it cannot be an email address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 320 && EMAIL.test(email) ? email : null;
}

export function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  return name.length >= 1 &&
    name.length <= 200 &&
    !CONTROL_CHARACTERS.test(name)
    ? name
    : null;
}

export type PasswordProblem = "too_short" | "too_long";

/**
 * Length is the rule (NIST SP 800-63B); no composition rules. Measured as
 * Better Auth measures it, so acceptance, reset and change agree.
 */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (password.length > PASSWORD_MAX_LENGTH) return "too_long";
  return null;
}

export type RoleSelectionProblem =
  "none" | "unknown" | "administrator_attorney";

export function parseRoleSelection(
  raw: readonly unknown[],
): { roles: LegalRole[] } | { problem: RoleSelectionProblem } {
  if (raw.length === 0) return { problem: "none" };
  const roles: LegalRole[] = [];
  for (const value of raw) {
    if (!isLegalRole(value)) return { problem: "unknown" };
    if (!roles.includes(value)) roles.push(value);
  }
  if (combinesAdministratorAndAttorney(roles)) {
    return { problem: "administrator_attorney" };
  }
  return { roles };
}

/** Better Auth's password-reset tokens are URL-safe; anything else is not a link we sent. */
const RESET_TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

export function isPasswordResetToken(value: unknown): value is string {
  return typeof value === "string" && RESET_TOKEN.test(value);
}
