/**
 * LW-003 database schema: global identity, tenants, memberships and the first
 * tenant-domain table.
 *
 * Row-level security, functions and role grants live in the reviewed custom
 * SQL migration (db/migrations/0001_*), not here, so policy changes are read
 * as SQL. Every tenant-domain table must carry tenant_id, be listed in that
 * migration's RLS section and use composite (tenant_id, ...) references.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/** Global identity, shared across tenants. Accessed via lw_identity for sign-in. */
export const identitySchema = pgSchema("identity");
/** Tenant-scoped application data. Runtime access is via lw_app under RLS. */
export const appSchema = pgSchema("app");

/**
 * One global identity per person, also Better Auth's "user" model (LW-004,
 * ADR-003). Property names are Better Auth's field names except displayName,
 * which lib/auth maps from Better Auth's "name". image exists only because
 * Better Auth selects it; a check keeps it empty.
 */
export const users = identitySchema.table(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_lower_key").on(sql`lower(${table.email})`),
    check(
      "users_email_format_check",
      sql`${table.email} ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(${table.email}) <= 320`,
    ),
    check(
      "users_display_name_check",
      sql`length(btrim(${table.displayName})) between 1 and 200`,
    ),
    check("users_image_unused_check", sql`${table.image} is null`),
    // LW-004: Better Auth lowercases an email before an exact-match lookup,
    // so stored addresses must already be lowercase to be found at sign-in.
    check(
      "users_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`,
    ),
    // Names appear in plain-text emails; a line break could forge lines.
    check(
      "users_display_name_printable_check",
      sql`${table.displayName} !~ '[[:cntrl:]]'`,
    ),
  ],
);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

/**
 * Better Auth "session". Server-verified on every protected request.
 * expires_at is fixed at sign-in (the absolute limit); last_active_at is ours,
 * not Better Auth's, and carries the idle limit (ADR-003).
 */
export const sessions = identitySchema.table(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique("sessions_token_key"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...timestamps,
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

/**
 * Better Auth "account". Only the independent email/password credential is
 * allowed; optional Microsoft/Google/SSO providers stay disabled (ADR-002)
 * until a reviewed migration relaxes the provider check.
 */
export const accounts = identitySchema.table(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    unique("accounts_provider_account_key").on(
      table.providerId,
      table.accountId,
    ),
    index("accounts_user_id_idx").on(table.userId),
    check(
      "accounts_credential_only_check",
      sql`${table.providerId} = 'credential' and ${table.password} is not null`,
    ),
  ],
);

/** Better Auth "verification": password-reset and similar one-time tokens. */
export const verifications = identitySchema.table(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/**
 * Better Auth two-factor plugin. The secret and backup codes are encrypted by
 * Better Auth with the server secret; one row per user.
 */
export const twoFactors = identitySchema.table("two_factors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique("two_factors_user_id_key")
    .references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(true),
  failedVerificationCount: integer("failed_verification_count")
    .notNull()
    .default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/**
 * Authenticator codes already accepted, so each is accepted only once while
 * it is valid (NIST SP 800-63B 5.1.4.2; RFC 6238 5.2). Better Auth accepts a
 * code for the previous, current and next 30-second step and does not track
 * use itself. Stores a SHA-256 digest of user and code, kept for minutes.
 */
export const usedAuthenticatorCodes = identitySchema.table(
  "used_authenticator_codes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeDigest: text("code_digest").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({
      name: "used_authenticator_codes_pkey",
      columns: [table.userId, table.codeDigest],
    }),
    check(
      "used_authenticator_codes_digest_check",
      sql`${table.codeDigest} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

/**
 * Fixed-window counters for lib/auth/rate-limit.ts. Keys are a rule name plus
 * a SHA-256 digest of the subject (account email or client address), so no
 * raw email or IP address is stored. Better Auth's own limiter is not used:
 * its HTTP endpoints are not mounted (ADR-003).
 */
export const rateLimits = identitySchema.table(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStartedAt: timestamp("window_started_at", {
      withTimezone: true,
    }).notNull(),
  },
  (table) => [
    check(
      "rate_limits_key_format_check",
      sql`${table.key} ~ '^[a-z0-9:-]{1,64}:[0-9a-f]{64}$'`,
    ),
    check("rate_limits_count_check", sql`${table.count} >= 1`),
  ],
);

export const tenants = appSchema.table(
  "tenants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique("tenants_slug_key"),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "tenants_slug_format_check",
      sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${table.slug}) between 3 and 63`,
    ),
    check(
      "tenants_name_check",
      sql`length(btrim(${table.name})) between 1 and 200`,
    ),
  ],
);

export const membershipStatuses = ["active", "revoked"] as const;
export type MembershipStatus = (typeof membershipStatuses)[number];

/**
 * A user's membership in one tenant. Only an active membership can establish
 * tenant context. Roles and matter grants are LW-005; this row is identity only.
 */
export const tenantMemberships = appSchema.table(
  "tenant_memberships",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: text("status", { enum: membershipStatuses })
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({
      name: "tenant_memberships_pkey",
      columns: [table.tenantId, table.userId],
    }),
    index("tenant_memberships_user_active_idx")
      .on(table.userId)
      .where(sql`${table.status} = 'active'`),
    check(
      "tenant_memberships_status_check",
      sql`${table.status} in ('active', 'revoked')`,
    ),
    check(
      "tenant_memberships_revoked_at_check",
      sql`(${table.status} = 'revoked') = (${table.revokedAt} is not null)`,
    ),
  ],
);

/**
 * First tenant-domain table. Codes are unique per tenant, not globally, and an
 * optional lead must be a member of the same tenant (composite foreign key).
 */
export const businessUnits = appSchema.table(
  "business_units",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    id: uuid("id").notNull().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    leadUserId: uuid("lead_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "business_units_pkey",
      columns: [table.tenantId, table.id],
    }),
    unique("business_units_tenant_code_key").on(table.tenantId, table.code),
    foreignKey({
      name: "business_units_lead_membership_fkey",
      columns: [table.tenantId, table.leadUserId],
      foreignColumns: [tenantMemberships.tenantId, tenantMemberships.userId],
    }).onDelete("restrict"),
    check(
      "business_units_code_format_check",
      sql`${table.code} ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'`,
    ),
    check(
      "business_units_name_check",
      sql`length(btrim(${table.name})) between 1 and 200`,
    ),
  ],
);

/**
 * Legal roles from docs/security/access-policy.md, as stored values. LW-004
 * uses legal_administrator to authorize invitations, access revocation and
 * two-step verification resets; LW-005 owns the full role/action matrix.
 * Contracts-area roles are added by LW-036/037 migrations.
 */
export const legalRoles = [
  "attorney",
  "paralegal",
  "legal_administrative_staff",
  "legal_administrator",
  "leadership",
] as const;
export type LegalRole = (typeof legalRoles)[number];

const legalRoleCheck = (column: AnyPgColumn) =>
  sql`${column} in ('attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership')`;

/** Roles held through a membership; a person may hold several (access policy). */
export const membershipRoles = appSchema.table(
  "membership_roles",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    userId: uuid("user_id").notNull(),
    role: text("role", { enum: legalRoles }).notNull(),
    grantedBy: uuid("granted_by"),
    grantedAt: timestamp("granted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "membership_roles_pkey",
      columns: [table.tenantId, table.userId, table.role],
    }),
    foreignKey({
      name: "membership_roles_membership_fkey",
      columns: [table.tenantId, table.userId],
      foreignColumns: [tenantMemberships.tenantId, tenantMemberships.userId],
    }).onDelete("restrict"),
    foreignKey({
      name: "membership_roles_granted_by_fkey",
      columns: [table.tenantId, table.grantedBy],
      foreignColumns: [tenantMemberships.tenantId, tenantMemberships.userId],
    }).onDelete("restrict"),
    check("membership_roles_role_check", legalRoleCheck(table.role)),
  ],
);

/**
 * Tenant-scoped, single-use invitation (ADR-002). Only a SHA-256 hash of the
 * emailed token is stored. token_hash is globally unique because acceptance
 * looks it up before any tenant context exists; it is a random digest, not
 * tenant business data. Pending means neither accepted nor revoked; expiry is
 * checked at acceptance time.
 */
export const invitations = appSchema.table(
  "invitations",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    id: uuid("id").notNull().defaultRandom(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    /** One or more legal roles granted on acceptance (access policy). */
    roles: text("roles", { enum: legalRoles }).array().notNull(),
    tokenHash: text("token_hash").notNull(),
    /**
     * NULL only for the operator bootstrap invitation of the person a
     * department chooses to manage the system (Legal Administrator role,
     * whatever their job title); everyone else is invited by a member.
     */
    invitedBy: uuid("invited_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedUserId: uuid("accepted_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by"),
  },
  (table) => [
    primaryKey({
      name: "invitations_pkey",
      columns: [table.tenantId, table.id],
    }),
    unique("invitations_token_hash_key").on(table.tokenHash),
    uniqueIndex("invitations_pending_email_key")
      .on(table.tenantId, sql`lower(${table.email})`)
      .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
    foreignKey({
      name: "invitations_invited_by_fkey",
      columns: [table.tenantId, table.invitedBy],
      foreignColumns: [tenantMemberships.tenantId, tenantMemberships.userId],
    }).onDelete("restrict"),
    foreignKey({
      name: "invitations_revoked_by_fkey",
      columns: [table.tenantId, table.revokedBy],
      foreignColumns: [tenantMemberships.tenantId, tenantMemberships.userId],
    }).onDelete("restrict"),
    check(
      "invitations_email_format_check",
      sql`${table.email} ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length(${table.email}) <= 320`,
    ),
    check(
      "invitations_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      "invitations_display_name_check",
      sql`length(btrim(${table.displayName})) between 1 and 200 and ${table.displayName} !~ '[[:cntrl:]]'`,
    ),
    check(
      "invitations_roles_check",
      sql`cardinality(${table.roles}) between 1 and 5 and ${table.roles} <@ array['attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership']::text[]`,
    ),
    // User decision, December 12, 2026: the system manager is not an attorney
    // unless the department is one attorney (only a bootstrap invitation into
    // an empty department may combine the roles; acceptance re-checks).
    check(
      "invitations_attorney_administrator_check",
      sql`${table.invitedBy} is null or not ('legal_administrator' = any(${table.roles}) and 'attorney' = any(${table.roles}))`,
    ),
    check(
      "invitations_bootstrap_role_check",
      sql`${table.invitedBy} is not null or 'legal_administrator' = any(${table.roles})`,
    ),
    check(
      "invitations_token_hash_format_check",
      sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "invitations_expiry_check",
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    check(
      "invitations_accepted_consistency_check",
      sql`(${table.acceptedAt} is null) = (${table.acceptedUserId} is null)`,
    ),
    check(
      "invitations_revoked_consistency_check",
      sql`(${table.revokedAt} is null) = (${table.revokedBy} is null)`,
    ),
    check(
      "invitations_single_outcome_check",
      sql`${table.acceptedAt} is null or ${table.revokedAt} is null`,
    ),
  ],
);

export const securityEventTypes = [
  "invitation_created",
  "invitation_revoked",
  "invitation_accepted",
  "membership_revoked",
  "two_factor_reset",
  "sign_in",
  "password_reset",
  "password_changed",
  "two_factor_enabled",
  "recovery_codes_regenerated",
  "administrator_handover",
] as const;
export type SecurityEventType = (typeof securityEventTypes)[number];

/**
 * Append-only identity security events (LW-004). Written only by reviewed
 * SECURITY DEFINER functions; no role may update or delete them, and a tenant's
 * Legal Administrators may read that tenant's events. Holds IDs and event
 * types only, never emails, names, tokens or codes. LW-006 generalizes audit
 * history.
 */
export const securityEvents = identitySchema.table(
  "security_events",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    eventType: text("event_type", { enum: securityEventTypes }).notNull(),
    tenantId: uuid("tenant_id").references(() => tenants.id, {
      onDelete: "restrict",
    }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    subjectUserId: uuid("subject_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
  },
  (table) => [
    index("security_events_subject_idx").on(
      table.subjectUserId,
      table.occurredAt,
    ),
    index("security_events_tenant_idx").on(table.tenantId, table.occurredAt),
    check(
      "security_events_type_check",
      sql`${table.eventType} in ('invitation_created', 'invitation_revoked', 'invitation_accepted', 'membership_revoked', 'two_factor_reset', 'sign_in', 'password_reset', 'password_changed', 'two_factor_enabled', 'recovery_codes_regenerated', 'administrator_handover')`,
    ),
  ],
);

/**
 * Email notices, named from the recipient's point of view. "member_*" go to a
 * department's other Legal Administrators; "your_*" go to the person the event
 * is about (access policy, "Keeping people informed").
 */
export const notificationKinds = [
  "member_joined",
  "member_access_revoked",
  "member_two_factor_reset",
  "administrator_handover",
  "your_two_factor_reset",
  "your_password_changed",
  "your_two_factor_enabled",
  "your_recovery_codes_regenerated",
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

/**
 * Notification outbox (LW-004). Rows are queued by a trigger on
 * security_events in the same transaction as the event, so no code path can
 * record an event and forget its notice. Names are copied at event time so a
 * notice describes what happened then; emails are read at send time. Only
 * lw_identity's sender reads it and records delivery attempts.
 */
export const notifications = identitySchema.table(
  "notifications",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    eventId: bigint("event_id", { mode: "number" })
      .notNull()
      .references(() => securityEvents.id, { onDelete: "restrict" }),
    recipientUserId: uuid("recipient_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: notificationKinds }).notNull(),
    tenantName: text("tenant_name"),
    actorDisplayName: text("actor_display_name"),
    subjectDisplayName: text("subject_display_name"),
    roles: text("roles", { enum: legalRoles }).array(),
    attempts: integer("attempts").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (table) => [
    unique("notifications_event_recipient_kind_key").on(
      table.eventId,
      table.recipientUserId,
      table.kind,
    ),
    index("notifications_unsent_idx")
      .on(table.id)
      .where(sql`${table.sentAt} is null`),
    check(
      "notifications_kind_check",
      sql`${table.kind} in ('member_joined', 'member_access_revoked', 'member_two_factor_reset', 'administrator_handover', 'your_two_factor_reset', 'your_password_changed', 'your_two_factor_enabled', 'your_recovery_codes_regenerated')`,
    ),
    check(
      "notifications_roles_check",
      sql`${table.roles} is null or ${table.roles} <@ array['attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership']::text[]`,
    ),
    check("notifications_attempts_check", sql`${table.attempts} >= 0`),
    check(
      "notifications_sent_after_attempt_check",
      sql`${table.sentAt} is null or ${table.lastAttemptAt} is not null`,
    ),
  ],
);
