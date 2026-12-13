/**
 * Better Auth instance for Legal Workspaces (LW-004, ADR-003).
 *
 * Framework-neutral so tests can build one against the test database; the
 * application's instance lives in lib/auth/server.ts. Better Auth's HTTP
 * handler is deliberately not mounted: every flow is a server action that
 * calls auth.api.*, so there is no /api/auth surface, Next.js checks each
 * action's Origin, and lib/auth/rate-limit.ts applies the abuse limits
 * (Better Auth's own limiter covers only its HTTP handler).
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import {
  accounts,
  sessions,
  twoFactors,
  users,
  verifications,
} from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import { recordSecurityEvent } from "../identity/events";
import type { AuthConfig } from "./config";
import { passwordResetEmail } from "./emails";
import type { Mailer } from "./mailer";
import {
  AUTHENTICATOR_ISSUER,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RESET_LIFETIME_SECONDS,
  RECOVERY_CODE_COUNT,
  SESSION_ABSOLUTE_SECONDS,
  SESSION_FRESH_SECONDS,
  TWO_FACTOR_CHALLENGE_SECONDS,
  TWO_FACTOR_LOCKOUT_SECONDS,
  TWO_FACTOR_MAX_FAILURES,
} from "./policy";

export interface AuthDependencies {
  readonly config: AuthConfig;
  /** Connected as lw_identity. */
  readonly db: RuntimeDatabase;
  readonly mailer: Mailer;
  /**
   * Runs email delivery after the response so a password-reset request for a
   * known address takes no longer than one for an unknown address.
   */
  readonly runInBackground?: (task: Promise<unknown>) => void;
}

const EMAIL_PATTERN = /[^\s@]+@[^\s@]+/g;
const LONG_OPAQUE_VALUE = /[A-Za-z0-9_-]{24,}/g;

/** Library messages only; arguments (users, requests, errors) are dropped. */
function redactedLog(
  level: "debug" | "info" | "warn" | "error",
  message: string,
): void {
  if (level === "debug" || level === "info") return;
  const safe = message
    .replace(EMAIL_PATTERN, "[email]")
    .replace(LONG_OPAQUE_VALUE, "[redacted]");
  console.warn(`auth ${level}: ${safe}`);
}

export function createAuth({
  config,
  db,
  mailer,
  runInBackground,
}: AuthDependencies) {
  return betterAuth({
    appName: "Legal Workspaces",
    baseURL: config.baseUrl,
    secret: config.secret,
    trustedOrigins: [config.baseUrl],
    database: drizzleAdapter(db, {
      provider: "pg",
      // Explicit model-to-table map; no pluralization guesswork.
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        twoFactor: twoFactors,
      },
    }),
    user: {
      fields: { name: "displayName" },
    },
    session: {
      // Fixed at sign-in: the 8-hour absolute limit and the cookie's lifetime.
      // The 30-minute idle limit is enforced in lib/auth/session.ts from
      // sessions.last_active_at, because a sliding cookie cannot be renewed
      // while a Server Component renders (ADR-003).
      expiresIn: SESSION_ABSOLUTE_SECONDS,
      disableSessionRefresh: true,
      freshAge: SESSION_FRESH_SECONDS,
      cookieCache: { enabled: false },
    },
    account: {
      accountLinking: { enabled: false },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      autoSignIn: false,
      requireEmailVerification: false,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      resetPasswordTokenExpiresIn: PASSWORD_RESET_LIFETIME_SECONDS,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const resetUrl = new URL("/reset-password", config.baseUrl);
        resetUrl.searchParams.set("token", token);
        await mailer.send(
          passwordResetEmail({
            to: user.email,
            name: user.name,
            resetUrl: resetUrl.toString(),
            expiresAt: new Date(
              Date.now() + PASSWORD_RESET_LIFETIME_SECONDS * 1000,
            ),
          }),
        );
      },
      onPasswordReset: async ({ user }) => {
        await recordSecurityEvent(db, "password_reset", user.id);
      },
    },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { log: redactedLog },
    advanced: {
      cookiePrefix: "lw",
      useSecureCookies: config.secureCookies,
      database: { generateId: "uuid" },
      ipAddress:
        config.trustedClientIpHeader === null
          ? { disableIpTracking: true }
          : { ipAddressHeaders: [config.trustedClientIpHeader] },
      ...(runInBackground === undefined
        ? {}
        : { backgroundTasks: { handler: runInBackground } }),
    },
    plugins: [
      twoFactor({
        issuer: AUTHENTICATOR_ISSUER,
        skipVerificationOnEnable: false,
        twoFactorCookieMaxAge: TWO_FACTOR_CHALLENGE_SECONDS,
        backupCodeOptions: {
          amount: RECOVERY_CODE_COUNT,
          length: 10,
          storeBackupCodes: "encrypted",
        },
        accountLockout: {
          enabled: true,
          maxFailedAttempts: TWO_FACTOR_MAX_FAILURES,
          durationSeconds: TWO_FACTOR_LOCKOUT_SECONDS,
        },
      }),
      // Must stay last: it copies Set-Cookie headers into Next.js cookies.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
