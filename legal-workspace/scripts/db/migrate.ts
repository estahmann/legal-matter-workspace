/**
 * Apply reviewed migrations as lw_migrator (never as the runtime role).
 * Usage: tsx scripts/db/migrate.ts [--database=dev|test]
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import {
  DATABASE_NAMES,
  assertSafeLocalTarget,
  connectionConfig,
  parseTarget,
  runCli,
} from "./config";

const migrationsFolder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../db/migrations",
);

runCli("migrate", async () => {
  const database = DATABASE_NAMES[parseTarget(process.argv.slice(2))];
  assertSafeLocalTarget(database);
  const pool = new pg.Pool({
    ...connectionConfig("migrator", database),
    max: 1,
  });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
    console.log(`migrate: ${database} is up to date`);
  } finally {
    await pool.end();
  }
});
