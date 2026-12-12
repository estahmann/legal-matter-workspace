/**
 * Role and database provisioning shared by provision.ts and reset.ts (LW-003).
 *
 * Every operation runs as the cluster administrator on a loopback server and
 * only against the two project databases. Converges to the same privileges
 * whether objects are new or pre-existing.
 *
 * Roles:
 *   lw_migrator  owns schemas/tables; runs migrations and seed; BYPASSRLS
 *   lw_app       runtime domain role; not superuser, owner or BYPASSRLS
 *   lw_identity  sign-in / membership bootstrap; no tenant-domain grants
 */
import pg from "pg";
import {
  DATABASE_NAMES,
  ROLE_NAMES,
  type DatabaseName,
  type ManagedRole,
  assertSafeLocalTarget,
  connectionConfig,
  rolePassword,
} from "./config";

const ROLE_ATTRIBUTES: Record<ManagedRole, string> = {
  migrator:
    "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT BYPASSRLS",
  app: "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT NOBYPASSRLS",
  identity:
    "LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT NOBYPASSRLS",
};

/**
 * Opens an administrator session that never writes statement text to the
 * server log. ALTER ROLE ... PASSWORD carries a password, and PostgreSQL's
 * default log_min_error_statement would log it verbatim if the statement
 * failed. These settings are session-local and need superuser, which the
 * cluster bootstrap role has.
 */
async function withAdminSession<T>(
  database: string,
  work: (admin: pg.Client) => Promise<T>,
): Promise<T> {
  const admin = new pg.Client(connectionConfig("admin", database));
  await admin.connect();
  try {
    await admin.query("SET log_statement = 'none'");
    await admin.query("SET log_min_error_statement = 'panic'");
    await admin.query("SET log_min_duration_statement = -1");
    return await work(admin);
  } finally {
    await admin.end();
  }
}

export async function ensureRoles(): Promise<void> {
  await withAdminSession("postgres", async (admin) => {
    for (const kind of Object.keys(ROLE_NAMES) as ManagedRole[]) {
      const name = ROLE_NAMES[kind];
      const existing = await admin.query(
        "select 1 from pg_roles where rolname = $1",
        [name],
      );
      const verb = existing.rowCount ? "ALTER" : "CREATE";
      await admin.query(
        `${verb} ROLE ${admin.escapeIdentifier(name)} WITH ${ROLE_ATTRIBUTES[kind]} PASSWORD ${admin.escapeLiteral(rolePassword(kind))}`,
      );
      console.log(
        `provision: role ${name} ${existing.rowCount ? "verified" : "created"}`,
      );
    }
  });
}

async function createDatabase(
  admin: pg.Client,
  database: DatabaseName,
): Promise<void> {
  await admin.query(
    `CREATE DATABASE ${admin.escapeIdentifier(database)} OWNER ${admin.escapeIdentifier(ROLE_NAMES.migrator)} ENCODING 'UTF8' TEMPLATE template0`,
  );
}

/** Creates the database if absent. Never alters an existing one's contents. */
export async function ensureDatabase(database: DatabaseName): Promise<void> {
  assertSafeLocalTarget(database);
  await withAdminSession("postgres", async (admin) => {
    const existing = await admin.query(
      "select 1 from pg_database where datname = $1",
      [database],
    );
    if (existing.rowCount) return;
    await createDatabase(admin, database);
    console.log(`provision: database ${database} created`);
  });
}

/** Destroys and recreates one project database. Callers confirm intent. */
export async function recreateDatabase(database: DatabaseName): Promise<void> {
  assertSafeLocalTarget(database);
  await withAdminSession("postgres", async (admin) => {
    await admin.query(
      `DROP DATABASE IF EXISTS ${admin.escapeIdentifier(database)} WITH (FORCE)`,
    );
    await createDatabase(admin, database);
  });
  console.log(`reset: ${database} recreated empty`);
}

/**
 * Database-level privileges: only the runtime and identity roles may connect
 * besides the owner, with no TEMPORARY or CREATE rights, and nobody else may
 * use the default public schema. Table-level grants live in migrations.
 */
export async function configureDatabase(database: DatabaseName): Promise<void> {
  assertSafeLocalTarget(database);
  await withAdminSession(database, async (admin) => {
    const db = admin.escapeIdentifier(database);
    const runtimeRoles = [ROLE_NAMES.app, ROLE_NAMES.identity]
      .map((role) => admin.escapeIdentifier(role))
      .join(", ");
    await admin.query(`REVOKE ALL ON DATABASE ${db} FROM PUBLIC`);
    await admin.query(`REVOKE ALL ON DATABASE ${db} FROM ${runtimeRoles}`);
    await admin.query(`GRANT CONNECT ON DATABASE ${db} TO ${runtimeRoles}`);
    await admin.query("REVOKE ALL ON SCHEMA public FROM PUBLIC");
  });
  console.log(`provision: database ${database} privileges configured`);
}

export async function provisionAll(): Promise<void> {
  await ensureRoles();
  for (const database of Object.values(DATABASE_NAMES)) {
    await ensureDatabase(database);
    await configureDatabase(database);
  }
}
