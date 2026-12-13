/**
 * Sign-in flows (LW-004). Framework-neutral: the server actions in app/ are
 * thin wrappers around these functions, and the database tests call them
 * directly, so both exercise the same code.
 *
 * Each flow applies the abuse limits, calls Better Auth's server API, records
 * the security event, and returns a typed outcome plus the response headers
 * (Set-Cookie). In a server action the nextCookies plugin has already copied
 * those cookies into the response; tests use the returned headers instead.
 *
 * Outcomes never reveal whether an email address has an account.
 */
import { isAPIError } from "better-auth/api";
import { and, eq, ne } from "drizzle-orm";
import { sessions } from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import { claimAuthenticatorCode } from "../identity/authenticator-codes";
import { recordSecurityEvent } from "../identity/events";
import { touchSession } from "../identity/session-activity";
import type { AuthConfig } from "./config";
import type { Auth } from "./create-auth";
import { RATE_RULES } from "./policy";
import { consumeRateLimit } from "./rate-limit";

export interface FlowDependencies {
  readonly auth: Auth;
  /** Connected as lw_identity. */
  readonly identityDb: RuntimeDatabase;
  readonly config: AuthConfig;
}

export interface FlowResult<T> {
  readonly outcome: T;
  readonly headers: Headers | null;
}

function done<T>(outcome: T, headers: Headers | null = null): FlowResult<T> {
  return { outcome, headers };
}

/** Request headers carrying the cookies a response just set. */
function withResponseCookies(request: Headers, response: Headers): Headers {
  const cookies = response
    .getSetCookie()
    .map((line) => line.split(";", 1)[0]?.trim() ?? "")
    .filter((pair) => pair.includes("="));
  const next = new Headers(request);
  next.set("cookie", cookies.join("; "));
  return next;
}

function errorCode(error: unknown): string | null {
  if (!isAPIError(error)) return null;
  const code: unknown = error.body?.code;
  return typeof code === "string" ? code : null;
}

/**
 * The client address used for per-client limits: the trusted proxy header in
 * production, or one shared local bucket in development.
 */
export function clientKey(headers: Headers, config: AuthConfig): string {
  if (config.trustedClientIpHeader === null) return "local";
  const value = headers.get(config.trustedClientIpHeader)?.trim() ?? "";
  return value === "" || value.length > 64 ? "unknown" : value;
}

// ---------------------------------------------------------------------------
// Signed-in session
// ---------------------------------------------------------------------------

export interface VerifiedSession {
  readonly sessionId: string;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly twoFactorEnabled: boolean;
}

/**
 * Verifies the session cookie with Better Auth, then applies the idle and
 * absolute limits. Returns null for no session or an ended one.
 */
export async function verifySession(
  deps: FlowDependencies,
  headers: Headers,
  now: Date = new Date(),
): Promise<VerifiedSession | null> {
  const result = await deps.auth.api.getSession({ headers });
  if (result === null) return null;
  const activity = await touchSession(deps.identityDb, result.session.id, now);
  if (activity === "ended") return null;
  return {
    sessionId: result.session.id,
    userId: result.user.id,
    email: result.user.email,
    displayName: result.user.name,
    twoFactorEnabled: result.user.twoFactorEnabled === true,
  };
}

// ---------------------------------------------------------------------------
// Sign in: password, then authenticator or recovery code
// ---------------------------------------------------------------------------

export type PasswordSignInOutcome =
  | { readonly kind: "code_required" }
  | { readonly kind: "setup_required" }
  | { readonly kind: "invalid_credentials" }
  | { readonly kind: "rate_limited" };

export async function signInWithPassword(
  deps: FlowDependencies,
  input: {
    readonly email: string;
    readonly password: string;
    readonly headers: Headers;
  },
): Promise<FlowResult<PasswordSignInOutcome>> {
  const client = clientKey(input.headers, deps.config);
  const accountAllowed = await consumeRateLimit(
    deps.identityDb,
    RATE_RULES.signInAccount,
    input.email,
  );
  const clientAllowed = await consumeRateLimit(
    deps.identityDb,
    RATE_RULES.signInClient,
    client,
  );
  if (!accountAllowed || !clientAllowed) return done({ kind: "rate_limited" });

  try {
    const { headers, response } = await deps.auth.api.signInEmail({
      body: { email: input.email, password: input.password, rememberMe: true },
      headers: input.headers,
      returnHeaders: true,
    });
    if (
      "twoFactorRedirect" in response &&
      response.twoFactorRedirect === true
    ) {
      return done({ kind: "code_required" }, headers);
    }
    // No authenticator yet (a new member, or after an administrator reset):
    // the session reaches only the two-step setup page (lib/auth/session.ts).
    if ("user" in response) {
      await recordSecurityEvent(deps.identityDb, "sign_in", response.user.id);
    }
    return done({ kind: "setup_required" }, headers);
  } catch (error) {
    if (errorCode(error) !== null) return done({ kind: "invalid_credentials" });
    throw error;
  }
}

export type CodeKind = "authenticator" | "recovery";

export type CodeOutcome =
  | { readonly kind: "signed_in" }
  | { readonly kind: "invalid_code" }
  | { readonly kind: "locked" }
  | { readonly kind: "start_again" }
  | { readonly kind: "rate_limited" };

export async function verifySignInCode(
  deps: FlowDependencies,
  input: {
    readonly code: string;
    readonly codeKind: CodeKind;
    readonly headers: Headers;
  },
): Promise<FlowResult<CodeOutcome>> {
  const allowed = await consumeRateLimit(
    deps.identityDb,
    RATE_RULES.twoFactorClient,
    clientKey(input.headers, deps.config),
  );
  if (!allowed) return done({ kind: "rate_limited" });

  // Codes are typed by people: ignore spaces and hyphens in authenticator
  // codes; recovery codes keep Better Auth's xxxxx-xxxxx form.
  const code =
    input.codeKind === "authenticator"
      ? input.code.replace(/[\s-]/g, "")
      : input.code.trim();
  try {
    const { headers, response } =
      input.codeKind === "authenticator"
        ? await deps.auth.api.verifyTOTP({
            body: { code, trustDevice: false },
            headers: input.headers,
            returnHeaders: true,
          })
        : await deps.auth.api.verifyBackupCode({
            body: { code, trustDevice: false },
            headers: input.headers,
            returnHeaders: true,
          });
    // A code Better Auth accepted may still be a replay inside its window.
    // By now Better Auth has consumed the sign-in challenge and issued a
    // session: end that session as sign-out does (which also expires its
    // cookie) and ask for a fresh start, since no second code can be tried.
    if (
      input.codeKind === "authenticator" &&
      !(await claimAuthenticatorCode(deps.identityDb, response.user.id, code))
    ) {
      const ended = await deps.auth.api.signOut({
        headers: withResponseCookies(input.headers, headers),
        returnHeaders: true,
      });
      return done({ kind: "start_again" }, ended.headers);
    }
    await recordSecurityEvent(deps.identityDb, "sign_in", response.user.id);
    return done({ kind: "signed_in" }, headers);
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_CODE":
      case "INVALID_BACKUP_CODE":
        return done({ kind: "invalid_code" });
      case "ACCOUNT_TEMPORARILY_LOCKED":
        return done({ kind: "locked" });
      case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      case "INVALID_TWO_FACTOR_COOKIE":
      case "TOTP_NOT_ENABLED":
      case "UNAUTHORIZED":
        return done({ kind: "start_again" });
      default:
        throw error;
    }
  }
}

// ---------------------------------------------------------------------------
// Two-step verification setup and recovery codes
// ---------------------------------------------------------------------------

export type SetupStartOutcome =
  | {
      readonly kind: "started";
      readonly totpUri: string;
      readonly recoveryCodes: readonly string[];
    }
  | { readonly kind: "wrong_password" }
  | { readonly kind: "already_enabled" };

export async function beginTwoFactorSetup(
  deps: FlowDependencies,
  input: { readonly password: string; readonly headers: Headers },
): Promise<FlowResult<SetupStartOutcome>> {
  try {
    const { headers, response } = await deps.auth.api.enableTwoFactor({
      body: { password: input.password },
      headers: input.headers,
      returnHeaders: true,
    });
    if (response.method !== "totp" || response.totpURI === undefined) {
      throw new Error("Two-step setup did not return an authenticator link.");
    }
    return done(
      {
        kind: "started",
        totpUri: response.totpURI,
        recoveryCodes: response.backupCodes ?? [],
      },
      headers,
    );
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_PASSWORD":
        return done({ kind: "wrong_password" });
      case "TOTP_ALREADY_ENABLED":
        return done({ kind: "already_enabled" });
      default:
        throw error;
    }
  }
}

export type SetupFinishOutcome =
  | { readonly kind: "enabled" }
  | { readonly kind: "invalid_code" }
  | { readonly kind: "start_again" };

export async function finishTwoFactorSetup(
  deps: FlowDependencies,
  input: { readonly code: string; readonly headers: Headers },
): Promise<FlowResult<SetupFinishOutcome>> {
  const code = input.code.replace(/[\s-]/g, "");
  try {
    const { headers, response } = await deps.auth.api.verifyTOTP({
      body: { code, trustDevice: false },
      headers: input.headers,
      returnHeaders: true,
    });
    // The confirming code must not also work for a sign-in moments later.
    await claimAuthenticatorCode(deps.identityDb, response.user.id, code);
    // Any other session was created with the password alone. Now that the
    // account requires a code, none of them may count as verified. Better
    // Auth replaced this session while verifying; ask it which session the
    // new cookie belongs to, and keep only that one.
    const current = await deps.auth.api.getSession({
      headers: withResponseCookies(input.headers, headers),
    });
    await deps.identityDb
      .delete(sessions)
      .where(
        current === null
          ? eq(sessions.userId, response.user.id)
          : and(
              eq(sessions.userId, response.user.id),
              ne(sessions.id, current.session.id),
            ),
      );
    await recordSecurityEvent(
      deps.identityDb,
      "two_factor_enabled",
      response.user.id,
    );
    return done({ kind: "enabled" }, headers);
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_CODE":
        return done({ kind: "invalid_code" });
      case "TOTP_NOT_ENABLED":
      case "UNAUTHORIZED":
        return done({ kind: "start_again" });
      default:
        throw error;
    }
  }
}

export type RecoveryCodesOutcome =
  | { readonly kind: "created"; readonly recoveryCodes: readonly string[] }
  | { readonly kind: "wrong_password" };

export async function regenerateRecoveryCodes(
  deps: FlowDependencies,
  input: {
    readonly password: string;
    readonly userId: string;
    readonly headers: Headers;
  },
): Promise<FlowResult<RecoveryCodesOutcome>> {
  try {
    const { headers, response } = await deps.auth.api.generateBackupCodes({
      body: { password: input.password },
      headers: input.headers,
      returnHeaders: true,
    });
    await recordSecurityEvent(
      deps.identityDb,
      "recovery_codes_regenerated",
      input.userId,
    );
    return done(
      { kind: "created", recoveryCodes: response.backupCodes },
      headers,
    );
  } catch (error) {
    if (errorCode(error) === "INVALID_PASSWORD") {
      return done({ kind: "wrong_password" });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

export type ResetRequestOutcome =
  { readonly kind: "sent_if_known" } | { readonly kind: "rate_limited" };

/** Same answer whether or not the address has an account. */
export async function requestPasswordReset(
  deps: FlowDependencies,
  input: { readonly email: string; readonly headers: Headers },
): Promise<FlowResult<ResetRequestOutcome>> {
  const accountAllowed = await consumeRateLimit(
    deps.identityDb,
    RATE_RULES.resetAccount,
    input.email,
  );
  const clientAllowed = await consumeRateLimit(
    deps.identityDb,
    RATE_RULES.resetClient,
    clientKey(input.headers, deps.config),
  );
  if (!clientAllowed) return done({ kind: "rate_limited" });
  // Over the per-account limit, answer as usual but send nothing more.
  if (accountAllowed) {
    await deps.auth.api.requestPasswordReset({
      body: { email: input.email },
      headers: input.headers,
    });
  }
  return done({ kind: "sent_if_known" });
}

export type ResetOutcome =
  | { readonly kind: "reset" }
  | { readonly kind: "invalid_link" }
  | { readonly kind: "invalid_password" };

export async function resetPassword(
  deps: FlowDependencies,
  input: {
    readonly token: string;
    readonly newPassword: string;
    readonly headers: Headers;
  },
): Promise<FlowResult<ResetOutcome>> {
  try {
    await deps.auth.api.resetPassword({
      body: { token: input.token, newPassword: input.newPassword },
      headers: input.headers,
    });
    return done({ kind: "reset" });
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_TOKEN":
        return done({ kind: "invalid_link" });
      case "PASSWORD_TOO_SHORT":
      case "PASSWORD_TOO_LONG":
        return done({ kind: "invalid_password" });
      default:
        throw error;
    }
  }
}

export type ChangePasswordOutcome =
  | { readonly kind: "changed" }
  | { readonly kind: "wrong_password" }
  | { readonly kind: "invalid_password" };

export async function changePassword(
  deps: FlowDependencies,
  input: {
    readonly currentPassword: string;
    readonly newPassword: string;
    readonly userId: string;
    readonly headers: Headers;
  },
): Promise<FlowResult<ChangePasswordOutcome>> {
  try {
    const { headers } = await deps.auth.api.changePassword({
      body: {
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
        revokeOtherSessions: true,
      },
      headers: input.headers,
      returnHeaders: true,
    });
    await recordSecurityEvent(
      deps.identityDb,
      "password_changed",
      input.userId,
    );
    return done({ kind: "changed" }, headers);
  } catch (error) {
    switch (errorCode(error)) {
      case "INVALID_PASSWORD":
        return done({ kind: "wrong_password" });
      case "PASSWORD_TOO_SHORT":
      case "PASSWORD_TOO_LONG":
        return done({ kind: "invalid_password" });
      default:
        throw error;
    }
  }
}

export async function signOut(
  deps: FlowDependencies,
  headers: Headers,
): Promise<FlowResult<{ readonly kind: "signed_out" }>> {
  const result = await deps.auth.api.signOut({ headers, returnHeaders: true });
  return done({ kind: "signed_out" }, result.headers);
}
