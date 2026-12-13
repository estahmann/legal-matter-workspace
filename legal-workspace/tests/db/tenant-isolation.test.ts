/**
 * LW-003 tenant isolation tests against a real PostgreSQL test database.
 *
 * Runtime assertions connect as lw_app / lw_identity exactly as the
 * application would. The privileged lw_migrator connection is used only to
 * arrange fixtures and observe ground truth. Run via `npm run test:db`, which
 * resets, migrates and seeds legal_workspace_test first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { and, eq, sql } from "drizzle-orm";
import pg from "pg";
import { fixtureTenants, fixtureUsers } from "../../lib/db/fixtures";
import { createRuntimeDatabase } from "../../lib/db/pool";
import { businessUnits, tenants, users } from "../../lib/db/schema";
import {
  TenantContextError,
  withTenantContext,
} from "../../lib/db/tenant-context";
import { DATABASE_NAMES, connectionConfig } from "../../scripts/db/config";

const database = DATABASE_NAMES.test;
const harborview = fixtureTenants.harborview.id;
const alderbrook = fixtureTenants.alderbrook.id;
const { avery, morgan, casey, jordan } = fixtureUsers;
const unknownUserId = "00000000-0000-4000-8000-000000000000";

// A single connection, so every runtime query reuses the same backend.
const runtime = createRuntimeDatabase({
  ...connectionConfig("app", database),
  max: 1,
});
const db = runtime.db;
const migrator = new pg.Pool({
  ...connectionConfig("migrator", database),
  max: 1,
});
const identity = new pg.Pool({
  ...connectionConfig("identity", database),
  max: 1,
});

/** PostgreSQL SQLSTATE from a pg error or a Drizzle-wrapped one. */
function sqlState(error: unknown): string | undefined {
  let current: unknown = error;
  while (current !== null && typeof current === "object") {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

async function rejectsWithState(
  operation: Promise<unknown>,
  expectedState: string,
): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.equal(sqlState(error), expectedState);
    return true;
  });
}

async function rejectsContext(userId: string, tenantId: string): Promise<void> {
  await assert.rejects(
    withTenantContext(db, { userId, tenantId }, async () => {
      assert.fail("work must not run without a verified context");
    }),
    TenantContextError,
  );
}

/** Ground truth as seen by the owner role, bypassing RLS. */
async function countUnits(filter: {
  code: string;
  tenantId?: string;
}): Promise<number> {
  const result = await migrator.query<{ count: number }>(
    `select count(*)::int as count from app.business_units
     where code = $1 and ($2::uuid is null or tenant_id = $2::uuid)`,
    [filter.code, filter.tenantId ?? null],
  );
  return result.rows[0].count;
}

async function unitName(tenantId: string, code: string): Promise<string> {
  const result = await migrator.query<{ name: string }>(
    "select name from app.business_units where tenant_id = $1 and code = $2",
    [tenantId, code],
  );
  assert.equal(result.rowCount, 1);
  return result.rows[0].name;
}

async function setMembershipStatus(
  tenantId: string,
  userId: string,
  status: "active" | "revoked",
): Promise<void> {
  await migrator.query(
    `update app.tenant_memberships
     set status = $3, revoked_at = case when $3 = 'revoked' then now() end
     where tenant_id = $1 and user_id = $2`,
    [tenantId, userId, status],
  );
}

before(async () => {
  const seeded = await migrator.query<{ count: number }>(
    "select count(*)::int as count from app.tenants",
  );
  assert.equal(
    seeded.rows[0].count,
    2,
    "run `npm run test:db` so the test database is reset and seeded",
  );
});

after(async () => {
  await Promise.all([runtime.pool.end(), migrator.end(), identity.end()]);
});

describe("runtime role", () => {
  test("is not superuser, BYPASSRLS or owner of any protected table", async () => {
    const role = await runtime.pool.query(
      "select rolname, rolsuper, rolbypassrls from pg_roles where rolname = current_user",
    );
    assert.deepEqual(role.rows[0], {
      rolname: "lw_app",
      rolsuper: false,
      rolbypassrls: false,
    });

    const owned = await runtime.pool.query(
      `select c.relname from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('app', 'identity')
         and pg_get_userbyid(c.relowner) = current_user`,
    );
    assert.equal(owned.rowCount, 0);
  });

  test("every table in the protected schemas enables and forces row-level security", async () => {
    const tables = await migrator.query<{
      name: string;
      enabled: boolean;
      forced: boolean;
    }>(
      `select n.nspname || '.' || c.relname as name,
              c.relrowsecurity as enabled, c.relforcerowsecurity as forced
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('app', 'identity') and c.relkind in ('r', 'p')`,
    );
    // Guard against a vacuous pass if the catalog query ever matches nothing.
    const names = new Set(tables.rows.map((table) => table.name));
    for (const expected of [
      "identity.users",
      "app.tenants",
      "app.tenant_memberships",
      "app.business_units",
    ]) {
      assert.ok(names.has(expected), `${expected} must exist`);
    }
    for (const table of tables.rows) {
      assert.ok(table.enabled, `${table.name} must enable RLS`);
      assert.ok(table.forced, `${table.name} must force RLS`);
    }
  });

  test("cannot create objects, temporary tables or alter policies", async () => {
    await rejectsWithState(
      runtime.pool.query("create table app.unauthorized (id int)"),
      "42501",
    );
    await rejectsWithState(
      runtime.pool.query("create temporary table unauthorized (id int)"),
      "42501",
    );
    await rejectsWithState(
      runtime.pool.query(
        "alter table app.business_units disable row level security",
      ),
      "42501",
    );
  });

  test("functions pin search_path and SECURITY DEFINER is allow-listed", async () => {
    const functions = await migrator.query<{
      name: string;
      definer: boolean;
      config: string[] | null;
    }>(
      `select n.nspname || '.' || p.proname as name,
              p.prosecdef as definer, p.proconfig as config
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('app', 'identity') order by 1`,
    );
    assert.ok(
      functions.rows.some((fn) => fn.name === "app.current_tenant_id"),
      "app.current_tenant_id must exist",
    );
    for (const fn of functions.rows) {
      assert.deepEqual(
        fn.config,
        ["search_path=pg_catalog, pg_temp"],
        `${fn.name} must pin search_path with pg_temp last`,
      );
    }
    // Adding a SECURITY DEFINER function requires security review and an
    // explicit update to this allow-list.
    assert.deepEqual(
      functions.rows
        .filter((fn) => fn.definer)
        .map((fn) => fn.name)
        .sort(),
      [
        "app.create_invitation",
        "app.current_tenant_id",
        "app.reset_two_factor",
        "app.revoke_invitation",
        "app.revoke_membership",
        "identity.accept_invitation_existing_account",
        "identity.accept_invitation_new_account",
        "identity.active_tenants_for_user",
        "identity.invitation_for_token",
        "identity.record_security_event",
      ],
    );
  });
});

describe("absent or invalid context fails closed", () => {
  test("reads outside withTenantContext return no rows", async () => {
    assert.equal((await db.select().from(businessUnits)).length, 0);
    assert.equal((await db.select().from(tenants)).length, 0);
    assert.equal((await db.select().from(users)).length, 0);
  });

  test("writes outside withTenantContext are rejected", async () => {
    await rejectsWithState(
      db
        .insert(businessUnits)
        .values({ tenantId: harborview, code: "NOCTX", name: "No context" }),
      "42501",
    );
    assert.equal(await countUnits({ code: "NOCTX" }), 0);
  });

  test("malformed identifiers are rejected before any query runs", async () => {
    await rejectsContext("not-a-uuid", harborview);
    await rejectsContext(avery.id, "");
    await rejectsContext(avery.id, `${harborview}' or '1'='1`);
  });

  test("raw settings without a matching membership expose nothing", async () => {
    // Simulates a bug or forged job that bypasses withTenantContext and sets
    // the settings directly: the database still requires active membership.
    const rows = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('app.user_id', ${avery.id}, true),
                   set_config('app.tenant_id', ${alderbrook}, true)`,
      );
      return tx.select().from(businessUnits);
    });
    assert.equal(rows.length, 0);
  });
});

describe("membership verification", () => {
  test("a member sees only their tenant, its rows and its members", async () => {
    const visible = await withTenantContext(
      db,
      { userId: avery.id, tenantId: harborview },
      async (tx) => ({
        units: await tx.select().from(businessUnits),
        tenants: await tx.select({ id: tenants.id }).from(tenants),
        users: await tx.select({ id: users.id }).from(users),
      }),
    );
    assert.ok(visible.units.length >= 2);
    assert.ok(visible.units.every((unit) => unit.tenantId === harborview));
    assert.deepEqual(
      visible.tenants.map((tenant) => tenant.id),
      [harborview],
    );
    // Revoked members (Jordan) stay visible for historical attribution;
    // Morgan, who belongs only to Alderbrook, does not.
    assert.deepEqual(
      new Set(visible.users.map((user) => user.id)),
      new Set([avery.id, casey.id, jordan.id]),
    );
  });

  test("a non-member cannot act in another tenant, including as a job actor", async () => {
    // A background-job payload naming Avery as actor for Alderbrook is forged.
    await rejectsContext(avery.id, alderbrook);
    await rejectsContext(unknownUserId, harborview);
  });

  test("a revoked membership cannot establish context", async () => {
    await rejectsContext(jordan.id, harborview);
  });

  test("revocation takes effect on the next transaction", async () => {
    const established = await withTenantContext(
      db,
      { userId: casey.id, tenantId: alderbrook },
      async (_tx, context) => context.tenantId,
    );
    assert.equal(established, alderbrook);

    await setMembershipStatus(alderbrook, casey.id, "revoked");
    try {
      await rejectsContext(casey.id, alderbrook);
      // Casey's membership in the other tenant is unaffected.
      const units = await withTenantContext(
        db,
        { userId: casey.id, tenantId: harborview },
        async (tx) => tx.select().from(businessUnits),
      );
      assert.ok(units.length > 0);
      assert.ok(units.every((unit) => unit.tenantId === harborview));
    } finally {
      await setMembershipStatus(alderbrook, casey.id, "active");
    }
  });
});

describe("cross-tenant reads and writes are rejected", () => {
  const asAvery = { userId: avery.id, tenantId: harborview };

  test("filtering explicitly for another tenant returns nothing", async () => {
    const rows = await withTenantContext(db, asAvery, async (tx) =>
      tx
        .select()
        .from(businessUnits)
        .where(eq(businessUnits.tenantId, alderbrook)),
    );
    assert.equal(rows.length, 0);
  });

  test("inserting a row for another tenant violates policy", async () => {
    await rejectsWithState(
      withTenantContext(db, asAvery, async (tx) =>
        tx.insert(businessUnits).values({
          tenantId: alderbrook,
          code: "XTENANT",
          name: "Cross tenant",
        }),
      ),
      "42501",
    );
    assert.equal(await countUnits({ code: "XTENANT" }), 0);
  });

  test("updating or deleting another tenant's rows affects nothing", async () => {
    const originalName = await unitName(alderbrook, "LIT");
    const affected = await withTenantContext(db, asAvery, async (tx) => ({
      updated: await tx
        .update(businessUnits)
        .set({ name: "Overwritten" })
        .where(eq(businessUnits.tenantId, alderbrook))
        .returning(),
      deleted: await tx
        .delete(businessUnits)
        .where(eq(businessUnits.tenantId, alderbrook))
        .returning(),
    }));
    assert.equal(affected.updated.length, 0);
    assert.equal(affected.deleted.length, 0);
    assert.equal(await unitName(alderbrook, "LIT"), originalName);
  });

  test("moving an own row into another tenant violates policy", async () => {
    await rejectsWithState(
      withTenantContext(db, asAvery, async (tx) =>
        tx
          .update(businessUnits)
          .set({ tenantId: alderbrook })
          .where(
            and(
              eq(businessUnits.tenantId, harborview),
              eq(businessUnits.code, "EMP"),
            ),
          ),
      ),
      "42501",
    );
    assert.equal(await countUnits({ code: "EMP", tenantId: harborview }), 1);
  });

  test("a lead from another tenant is rejected by the composite foreign key", async () => {
    await rejectsWithState(
      withTenantContext(db, asAvery, async (tx) =>
        tx.insert(businessUnits).values({
          tenantId: harborview,
          code: "FKX",
          name: "Foreign lead",
          leadUserId: morgan.id,
        }),
      ),
      "23503",
    );
    assert.equal(await countUnits({ code: "FKX" }), 0);
  });
});

describe("tenant-local uniqueness", () => {
  test("the same code may exist in two tenants", async () => {
    assert.equal(await countUnits({ code: "LIT", tenantId: harborview }), 1);
    assert.equal(await countUnits({ code: "LIT", tenantId: alderbrook }), 1);
  });

  test("a duplicate code within one tenant is rejected", async () => {
    await rejectsWithState(
      withTenantContext(
        db,
        { userId: avery.id, tenantId: harborview },
        async (tx) =>
          tx
            .insert(businessUnits)
            .values({ tenantId: harborview, code: "LIT", name: "Duplicate" }),
      ),
      "23505",
    );
    assert.equal(await countUnits({ code: "LIT", tenantId: harborview }), 1);
  });
});

describe("transactions", () => {
  test("an error inside the context rolls back every write", async () => {
    await assert.rejects(
      withTenantContext(
        db,
        { userId: avery.id, tenantId: harborview },
        async (tx) => {
          await tx.insert(businessUnits).values({
            tenantId: harborview,
            code: "ROLLBK",
            name: "Rolled back",
          });
          throw new Error("simulated failure after write");
        },
      ),
      /simulated failure after write/,
    );
    assert.equal(await countUnits({ code: "ROLLBK" }), 0);
  });

  test("a committed write is visible only within its own tenant", async () => {
    await withTenantContext(
      db,
      { userId: avery.id, tenantId: harborview },
      async (tx) =>
        tx
          .insert(businessUnits)
          .values({ tenantId: harborview, code: "COMMIT", name: "Committed" }),
    );
    try {
      assert.equal(
        await countUnits({ code: "COMMIT", tenantId: harborview }),
        1,
      );
      const fromOtherTenant = await withTenantContext(
        db,
        { userId: morgan.id, tenantId: alderbrook },
        async (tx) =>
          tx
            .select()
            .from(businessUnits)
            .where(eq(businessUnits.code, "COMMIT")),
      );
      assert.equal(fromOtherTenant.length, 0);
    } finally {
      await migrator.query(
        "delete from app.business_units where tenant_id = $1 and code = $2",
        [harborview, "COMMIT"],
      );
    }
  });
});

describe("pooled connection reuse", () => {
  test("context never leaks between transactions on one connection", async () => {
    const backendPid = async (): Promise<number> =>
      (
        await runtime.pool.query<{ pid: number }>(
          "select pg_backend_pid() as pid",
        )
      ).rows[0].pid;
    const pid = await backendPid();

    const harborviewUnits = await withTenantContext(
      db,
      { userId: casey.id, tenantId: harborview },
      async (tx) => tx.select().from(businessUnits),
    );
    assert.equal(await backendPid(), pid);

    const alderbrookUnits = await withTenantContext(
      db,
      { userId: casey.id, tenantId: alderbrook },
      async (tx) => tx.select().from(businessUnits),
    );
    assert.equal(await backendPid(), pid);

    assert.ok(harborviewUnits.length > 0);
    assert.ok(alderbrookUnits.length > 0);
    assert.ok(harborviewUnits.every((unit) => unit.tenantId === harborview));
    assert.ok(alderbrookUnits.every((unit) => unit.tenantId === alderbrook));

    // After COMMIT the same backend carries no tenant context at all.
    const residue = await runtime.pool.query(
      `select nullif(current_setting('app.user_id', true), '') as user_id,
              nullif(current_setting('app.tenant_id', true), '') as tenant_id,
              (select count(*)::int from app.business_units) as visible_units`,
    );
    assert.deepEqual(residue.rows[0], {
      user_id: null,
      tenant_id: null,
      visible_units: 0,
    });

    // A rejected attempt also leaves nothing behind on that backend.
    await rejectsContext(avery.id, alderbrook);
    assert.equal(await backendPid(), pid);
    assert.equal((await db.select().from(businessUnits)).length, 0);
  });
});

describe("identity bootstrap boundary", () => {
  test("lw_identity lists one user's active tenants only through the bootstrap function", async () => {
    const result = await identity.query<{ tenant_id: string }>(
      "select tenant_id from identity.active_tenants_for_user($1)",
      [casey.id],
    );
    assert.deepEqual(
      result.rows.map((row) => row.tenant_id).sort(),
      [harborview, alderbrook].sort(),
    );
    const revoked = await identity.query(
      "select tenant_id from identity.active_tenants_for_user($1)",
      [jordan.id],
    );
    assert.equal(revoked.rowCount, 0);
    // LW-004 removed the table-wide bootstrap reads granted in LW-003.
    await rejectsWithState(
      identity.query("select * from app.tenant_memberships"),
      "42501",
    );
    await rejectsWithState(
      identity.query("select * from app.tenants"),
      "42501",
    );
  });

  test("lw_identity cannot read tenant-domain data or change memberships", async () => {
    await rejectsWithState(
      identity.query("select * from app.business_units"),
      "42501",
    );
    await rejectsWithState(
      identity.query(
        "update app.tenant_memberships set status = 'active' where user_id = $1",
        [jordan.id],
      ),
      "42501",
    );
    await rejectsWithState(
      identity.query("select app.current_tenant_id()"),
      "42501",
    );
  });
});
