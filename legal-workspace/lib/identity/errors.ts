/**
 * Typed errors for the identity database functions. Each custom SQLSTATE
 * raised in db/migrations/0003_identity_sign_in_security.sql maps to one
 * code here; any other database error is not an IdentityError and must be
 * treated as unexpected.
 */

const SQLSTATE_CODES = {
  LWA01: "not_authorized",
  LWA02: "invalid_invitation",
  LWA03: "account_exists",
  LWA04: "already_member",
  LWA05: "invalid_target",
  LWA06: "member_of_other_tenant",
  LWA07: "email_mismatch",
  LWA08: "two_factor_required",
  LWA09: "invalid_input",
  LWA10: "attorney_administrator_combination",
} as const;

export type IdentityErrorCode =
  (typeof SQLSTATE_CODES)[keyof typeof SQLSTATE_CODES];

export class IdentityError extends Error {
  constructor(readonly code: IdentityErrorCode) {
    super(code);
    this.name = "IdentityError";
  }
}

function isKnownSqlState(value: string): value is keyof typeof SQLSTATE_CODES {
  return Object.hasOwn(SQLSTATE_CODES, value);
}

/**
 * Finds a custom SQLSTATE anywhere in the cause chain (Drizzle wraps driver
 * errors) and returns the matching IdentityError, or null.
 */
export function toIdentityError(error: unknown): IdentityError | null {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current !== null; depth += 1) {
    if (current instanceof IdentityError) return current;
    if (typeof current !== "object") return null;
    if ("code" in current && typeof current.code === "string") {
      if (isKnownSqlState(current.code)) {
        return new IdentityError(SQLSTATE_CODES[current.code]);
      }
    }
    current = "cause" in current ? current.cause : null;
  }
  return null;
}

/** Rethrows anything that is not an identity error. */
export function asIdentityError(error: unknown): IdentityError {
  const identityError = toIdentityError(error);
  if (identityError === null) throw error;
  return identityError;
}
