/**
 * Runtime connection factory. Callers pass lw_app credentials; this module
 * must never be given migrator or administrator credentials.
 * Importable from tests and tooling; application code uses lib/db/server.ts.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";
import type { RuntimeDatabase } from "./tenant-context";

export interface RuntimeDatabaseHandle {
  readonly db: RuntimeDatabase;
  readonly pool: pg.Pool;
}

/** Parses a TCP port, rejecting anything that is not an integer 1–65535. */
export function parsePort(raw: string): number {
  const port = /^\d{1,5}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!(port >= 1 && port <= 65535)) {
    throw new Error("Database port must be an integer between 1 and 65535.");
  }
  return port;
}

export function createRuntimeDatabase(
  config: pg.PoolConfig,
): RuntimeDatabaseHandle {
  const pool = new pg.Pool({
    max: 10,
    idleTimeoutMillis: 30_000,
    application_name: "legal-workspace-app",
    ...config,
  });
  // An idle client error must not crash the server. Log only the driver's
  // message: it never contains credentials or query parameters.
  pool.on("error", (error) => {
    console.error("database pool error:", error.message);
  });
  return { db: drizzle(pool, { schema }), pool };
}
