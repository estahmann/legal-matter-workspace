/**
 * Runs each database test file against a freshly reset, migrated and seeded
 * test database, so suites never depend on one another's leftovers or order.
 * Usage: tsx scripts/db/run-tests.ts   (npm run test:db)
 *
 * Child processes get argument arrays, never a shell command string.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const testDirectory = path.join(appDirectory, "tests", "db");
const tsx = path.join(appDirectory, "node_modules", ".bin", "tsx");

function run(command: string, args: readonly string[]): boolean {
  const result = spawnSync(command, args, {
    cwd: appDirectory,
    stdio: "inherit",
  });
  return result.status === 0;
}

const files = readdirSync(testDirectory)
  .filter((name) => name.endsWith(".test.ts"))
  .sort();
if (files.length === 0) {
  console.error("No database test files found.");
  process.exit(1);
}

let failed = 0;
for (const file of files) {
  console.log(`\n# ${file}: resetting the test database`);
  const prepared =
    run(tsx, ["scripts/db/reset.ts", "--database=test"]) &&
    run(tsx, ["scripts/db/migrate.ts", "--database=test"]) &&
    run(tsx, ["scripts/db/seed.ts", "--database=test"]);
  if (!prepared) {
    console.error(`Could not prepare the test database for ${file}.`);
    process.exit(1);
  }
  if (
    !run(process.execPath, [
      "--import",
      "tsx",
      "--test",
      path.join("tests", "db", file),
    ])
  ) {
    failed += 1;
  }
}
console.log(
  `\n${files.length - failed} of ${files.length} database test files passed.`,
);
process.exit(failed === 0 ? 0 : 1);
