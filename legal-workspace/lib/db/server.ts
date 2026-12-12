/**
 * Server-only runtime database entry point. Importing this from a Client
 * Component fails the build. No route uses it yet; LW-004 onward will.
 *
 * The database name and password are required rather than defaulted so a
 * misconfigured deployment fails at startup instead of reaching the wrong
 * database. Only the lw_app runtime role may be configured here.
 */
import "server-only";
import {
  createRuntimeDatabase,
  parsePort,
  type RuntimeDatabaseHandle,
} from "./pool";

let handle: RuntimeDatabaseHandle | undefined;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server environment variable ${name}.`);
  return value;
}

export function runtimeDatabase(): RuntimeDatabaseHandle["db"] {
  handle ??= createRuntimeDatabase({
    host: process.env.LW_DB_HOST ?? "127.0.0.1",
    port: parsePort(process.env.LW_DB_PORT ?? "55432"),
    database: requireEnv("LW_DB_NAME"),
    user: process.env.LW_DB_APP_USER ?? "lw_app",
    password: requireEnv("LW_DB_APP_PASSWORD"),
  });
  return handle.db;
}

export { TenantContextError, withTenantContext } from "./tenant-context";
export type {
  TenantContextRequest,
  TenantTransaction,
  VerifiedTenantContext,
} from "./tenant-context";
