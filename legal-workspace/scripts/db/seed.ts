/**
 * Seed two fictional tenants, users, memberships and business units.
 * Idempotent (ON CONFLICT DO NOTHING) and atomic. Runs as lw_migrator on a
 * loopback, project-named database only.
 * Usage: tsx scripts/db/seed.ts [--database=dev|test]
 */
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import {
  FIXTURE_REVOKED_AT,
  fixtureBusinessUnits,
  fixtureMembershipRoles,
  fixtureMemberships,
  fixtureTenants,
  fixtureUsers,
} from "../../lib/db/fixtures";
import {
  businessUnits,
  membershipRoles,
  tenantMemberships,
  tenants,
  users,
} from "../../lib/db/schema";
import {
  DATABASE_NAMES,
  assertSafeLocalTarget,
  connectionConfig,
  parseTarget,
  runCli,
} from "./config";

runCli("seed", async () => {
  const database = DATABASE_NAMES[parseTarget(process.argv.slice(2))];
  assertSafeLocalTarget(database);
  const pool = new pg.Pool({
    ...connectionConfig("migrator", database),
    max: 1,
  });
  try {
    await drizzle(pool).transaction(async (tx) => {
      await tx
        .insert(tenants)
        .values(Object.values(fixtureTenants))
        .onConflictDoNothing();
      await tx
        .insert(users)
        .values(Object.values(fixtureUsers))
        .onConflictDoNothing();
      await tx
        .insert(tenantMemberships)
        .values(
          fixtureMemberships.map((membership) => ({
            tenantId: fixtureTenants[membership.tenant].id,
            userId: fixtureUsers[membership.user].id,
            status: membership.status,
            revokedAt:
              membership.status === "revoked" ? FIXTURE_REVOKED_AT : null,
          })),
        )
        .onConflictDoNothing();
      await tx
        .insert(businessUnits)
        .values(
          fixtureBusinessUnits.map((unit) => ({
            tenantId: fixtureTenants[unit.tenant].id,
            code: unit.code,
            name: unit.name,
            leadUserId: unit.lead === null ? null : fixtureUsers[unit.lead].id,
          })),
        )
        .onConflictDoNothing();
      await tx
        .insert(membershipRoles)
        .values(
          fixtureMembershipRoles.map((grant) => ({
            tenantId: fixtureTenants[grant.tenant].id,
            userId: fixtureUsers[grant.user].id,
            role: grant.role,
          })),
        )
        .onConflictDoNothing();
    });
    console.log(
      `seed: ${database} contains the ${Object.keys(fixtureTenants).length} fictional fixture tenants`,
    );
  } finally {
    await pool.end();
  }
});
