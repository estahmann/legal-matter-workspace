/**
 * Server-only sign-in services for the application (LW-004). Built once per
 * process from the environment on first use, so pages that need no sign-in
 * (and the production build) never require sign-in configuration.
 *
 * The identity connection uses lw_identity; tenant work uses lw_app through
 * lib/db/server.ts. Neither credential is ever given to the other module.
 */
import "server-only";
import { after } from "next/server";
import { createIdentityDatabase, parsePort } from "../db/pool";
import { runtimeDatabase } from "../db/server";
import type { RuntimeDatabase } from "../db/tenant-context";
import { dispatchNotifications } from "../identity/notifications";
import { parseAuthConfig, type AuthConfig } from "./config";
import { createAuth, type Auth } from "./create-auth";
import type { FlowDependencies } from "./flows";
import { DevMailboxMailer, type Mailer } from "./mailer";

export interface AuthServices {
  readonly auth: Auth;
  readonly config: AuthConfig;
  readonly flows: FlowDependencies;
  /** lw_identity: sessions, invitation acceptance, notices. */
  readonly identityDb: RuntimeDatabase;
  /** lw_app: everything inside a verified tenant context. */
  readonly appDb: RuntimeDatabase;
  readonly mailer: Mailer;
}

let services: AuthServices | undefined;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing server environment variable ${name}.`);
  return value;
}

function build(): AuthServices {
  const config = parseAuthConfig(process.env, process.cwd());
  const identity = createIdentityDatabase({
    host: process.env.LW_DB_HOST ?? "127.0.0.1",
    port: parsePort(process.env.LW_DB_PORT ?? "55432"),
    database: requireEnv("LW_DB_NAME"),
    user: process.env.LW_DB_IDENTITY_USER ?? "lw_identity",
    password: requireEnv("LW_DB_IDENTITY_PASSWORD"),
  });
  const mailer = new DevMailboxMailer(config.mailboxDirectory);
  const auth = createAuth({
    config,
    db: identity.db,
    mailer,
    // Email goes out after the response, so a reset request takes as long
    // for a known address as for an unknown one.
    runInBackground: (task) => {
      after(() =>
        task.catch(() => {
          console.warn("auth: a background email could not be sent");
        }),
      );
    },
  });
  return {
    auth,
    config,
    flows: { auth, identityDb: identity.db, config },
    identityDb: identity.db,
    appDb: runtimeDatabase(),
    mailer,
  };
}

export function authServices(): AuthServices {
  services ??= build();
  return services;
}

/**
 * Sends queued access notices after the response. Best effort: anything not
 * sent stays queued and goes with the next action that sends notices.
 */
export function sendQueuedNotices(): void {
  const { identityDb, mailer } = authServices();
  after(async () => {
    try {
      await dispatchNotifications(identityDb, mailer);
    } catch {
      console.warn("notices: sending failed; they remain queued");
    }
  });
}
