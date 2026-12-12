/**
 * Connection settings and safety guards for local database tooling (LW-003).
 *
 * Values come from environment variables, falling back to the git-ignored
 * secrets file written by scripts/db/cluster.sh. Passwords are never logged;
 * helpers return pg config objects rather than URLs so credentials cannot end
 * up in connection-string error messages.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PoolConfig } from "pg";
import { parsePort } from "../../lib/db/pool";

const appDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const defaultSecretsFile = path.resolve(
  appDirectory,
  "../.local/postgres16/secrets.env",
);

export const DATABASE_NAMES = {
  dev: "legal_workspace_dev",
  test: "legal_workspace_test",
} as const;
export type DatabaseTarget = keyof typeof DATABASE_NAMES;
export type DatabaseName = (typeof DATABASE_NAMES)[DatabaseTarget];

export const ROLE_NAMES = {
  migrator: "lw_migrator",
  app: "lw_app",
  identity: "lw_identity",
} as const;
export type ManagedRole = keyof typeof ROLE_NAMES;
export type RoleKind = ManagedRole | "admin";

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "::1",
  "localhost",
]);
const KNOWN_DATABASES: ReadonlySet<string> = new Set(
  Object.values(DATABASE_NAMES),
);

const PASSWORD_VARIABLES: Record<RoleKind, string> = {
  admin: "LW_DB_ADMIN_PASSWORD",
  migrator: "LW_DB_MIGRATOR_PASSWORD",
  app: "LW_DB_APP_PASSWORD",
  identity: "LW_DB_IDENTITY_PASSWORD",
};

function readSecretsFile(): Record<string, string> {
  const file = process.env.LW_DB_SECRETS_FILE ?? defaultSecretsFile;
  if (!existsSync(file)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  return values;
}

let cachedSecrets: Record<string, string> | undefined;

function setting(name: string): string | undefined {
  const fromEnvironment = process.env[name];
  if (fromEnvironment) return fromEnvironment;
  cachedSecrets ??= readSecretsFile();
  return cachedSecrets[name] || undefined;
}

function requireSetting(name: string): string {
  const value = setting(name);
  if (!value) {
    throw new Error(
      `Missing ${name}. Run "npm run db:cluster -- init" or set it in the environment.`,
    );
  }
  return value;
}

export function databaseHost(): string {
  return setting("LW_DB_HOST") ?? "127.0.0.1";
}

export function databasePort(): number {
  return parsePort(setting("LW_DB_PORT") ?? "55432");
}

/** Narrows a name to a project database after checking the loopback guard. */
export function assertSafeLocalTarget(
  database: string,
): asserts database is DatabaseName {
  const host = databaseHost();
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new Error(
      `Refusing to modify a database on non-loopback host "${host}".`,
    );
  }
  if (!KNOWN_DATABASES.has(database)) {
    throw new Error(`Refusing to modify unknown database "${database}".`);
  }
}

export function rolePassword(role: RoleKind): string {
  return requireSetting(PASSWORD_VARIABLES[role]);
}

export function roleUser(role: RoleKind): string {
  return role === "admin"
    ? (setting("LW_DB_ADMIN_USER") ?? "lw_admin")
    : ROLE_NAMES[role];
}

export function connectionConfig(role: RoleKind, database: string): PoolConfig {
  return {
    host: databaseHost(),
    port: databasePort(),
    user: roleUser(role),
    password: rolePassword(role),
    database,
    application_name: `legal-workspace-${role}`,
  };
}

/** Reads --database=dev|test (default dev) from command-line arguments. */
export function parseTarget(argv: readonly string[]): DatabaseTarget {
  const flag = argv.find((argument) => argument.startsWith("--database="));
  const value = flag === undefined ? "dev" : flag.slice("--database=".length);
  if (value !== "dev" && value !== "test") {
    throw new Error(`--database must be "dev" or "test", got "${value}".`);
  }
  return value;
}

/**
 * Runs a tooling entry point. Failures print only the error message (never
 * configuration) and set a non-zero exit code without cutting off cleanup.
 */
export function runCli(name: string, main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(
      `${name} failed:`,
      error instanceof Error ? error.message : "unknown error",
    );
    process.exitCode = 1;
  });
}
