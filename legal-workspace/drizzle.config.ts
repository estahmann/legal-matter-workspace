import { defineConfig } from "drizzle-kit";

// Used only to generate reviewed SQL migrations from lib/db/schema.ts.
// No credentials here: migrations are applied by scripts/db/migrate.ts as
// lw_migrator, and `drizzle-kit push` must not be used against any database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./db/migrations",
  strict: true,
  verbose: true,
});
