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
  check,
  foreignKey,
  index,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/** Global identity, shared across tenants. Accessed via lw_identity for sign-in. */
export const identitySchema = pgSchema("identity");
/** Tenant-scoped application data. Runtime access is via lw_app under RLS. */
export const appSchema = pgSchema("app");

export const users = identitySchema.table(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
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
