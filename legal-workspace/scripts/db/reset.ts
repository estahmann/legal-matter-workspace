/**
 * Drop and recreate ONE project database with its connect privileges.
 * All data in that database is destroyed; run migrate and seed afterwards.
 *
 * Safeguards: loopback host only; only legal_workspace_dev/legal_workspace_test;
 * the dev database additionally requires --yes. Other databases and clusters
 * are never touched.
 *
 * Usage: tsx scripts/db/reset.ts --database=test
 *        tsx scripts/db/reset.ts --database=dev --yes
 */
import { DATABASE_NAMES, parseTarget, runCli } from "./config";
import { configureDatabase, recreateDatabase } from "./provisioning";

runCli("reset", async () => {
  const args = process.argv.slice(2);
  const target = parseTarget(args);
  const database = DATABASE_NAMES[target];
  if (target === "dev" && !args.includes("--yes")) {
    throw new Error(
      `Resetting ${database} destroys local data; re-run with --yes to confirm.`,
    );
  }
  await recreateDatabase(database);
  await configureDatabase(database);
});
