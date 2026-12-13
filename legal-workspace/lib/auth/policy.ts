/**
 * Sign-in policy values (LW-004). Session limits are the user's decision of
 * December 12, 2026; the rest are ADR-003 choices. Change them only with an
 * ADR update, matching tests and the user guide pages that state them.
 */

/** Signed out after 30 minutes without activity. */
export const SESSION_IDLE_SECONDS = 30 * 60;
/** Signed out 8 hours after signing in, however active. */
export const SESSION_ABSOLUTE_SECONDS = 8 * 60 * 60;
/**
 * Activity is recorded at most once a minute (sessions.last_active_at), so an
 * idle session ends between 29 and 30 minutes after the last request.
 */
export const SESSION_REFRESH_SECONDS = 60;
/**
 * Better Auth's freshness window for any endpoint that requires a recent
 * sign-in. Our sensitive account changes (two-step setup, new recovery codes,
 * password change) also require the current password.
 */
export const SESSION_FRESH_SECONDS = 10 * 60;

export const INVITATION_LIFETIME_DAYS = 7;
export const PASSWORD_RESET_LIFETIME_SECONDS = 60 * 60;

/** NIST SP 800-63B allows 8 with MFA; legal data warrants a longer minimum. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const RECOVERY_CODE_COUNT = 10;
export const AUTHENTICATOR_ISSUER = "Legal Workspaces";

/** How long the code step of a sign-in stays open after the password step. */
export const TWO_FACTOR_CHALLENGE_SECONDS = 5 * 60;

/**
 * Better Auth accepts an authenticator code for up to 90 seconds (one step
 * either side); an accepted code is remembered for longer than that.
 */
export const AUTHENTICATOR_CODE_REUSE_SECONDS = 3 * 60;

/** Better Auth's account lockout across authenticator and recovery codes. */
export const TWO_FACTOR_MAX_FAILURES = 10;
export const TWO_FACTOR_LOCKOUT_SECONDS = 15 * 60;

export interface RateRule {
  /** Lowercase key prefix stored in identity.rate_limits. */
  readonly name: string;
  readonly windowSeconds: number;
  readonly max: number;
}

/**
 * Abuse limits for the sign-in server actions. "account" rules key on the
 * submitted email; "client" rules key on the trusted client address.
 */
export const RATE_RULES = {
  signInAccount: { name: "sign-in-account", windowSeconds: 15 * 60, max: 10 },
  signInClient: { name: "sign-in-client", windowSeconds: 60, max: 30 },
  twoFactorClient: { name: "two-factor-client", windowSeconds: 60, max: 20 },
  resetAccount: { name: "reset-account", windowSeconds: 60 * 60, max: 3 },
  resetClient: { name: "reset-client", windowSeconds: 60 * 60, max: 30 },
  invitationClient: {
    name: "invitation-client",
    windowSeconds: 60 * 60,
    max: 30,
  },
} as const satisfies Record<string, RateRule>;

/** Notices left unsent are retried, at most this often, this many times. */
export const NOTIFICATION_RETRY_SECONDS = 5 * 60;
export const NOTIFICATION_MAX_ATTEMPTS = 5;
export const NOTIFICATION_BATCH_SIZE = 25;
