/**
 * Operator tool: invite a department's first Legal Administrator (LW-004).
 *
 * Usage (from legal-workspace/):
 *   npm run auth:bootstrap -- --tenant=harborview \
 *     --email=quinn.harper@harborview.example.test --name="Quinn Harper" \
 *     [--attorney] [--database=dev|test]
 *
 * --attorney also grants Attorney, and only for a department with no members
 * (a one-attorney department). Local development only: loopback database,
 * project database names, and the invitation email is written to the private
 * development mailbox (default ../.local/mailbox). The one-time link is never
 * printed.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { DevMailboxMailer } from "../../lib/auth/mailer";
import * as schema from "../../lib/db/schema";
import { createBootstrapInvitation } from "../../lib/identity/bootstrap";
import {
  normalizeDisplayName,
  normalizeEmail,
} from "../../lib/identity/validation";
import {
  DATABASE_NAMES,
  assertSafeLocalTarget,
  connectionConfig,
  parseTarget,
  runCli,
} from "../db/config";

const appDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

function option(args: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return args
    .find((argument) => argument.startsWith(prefix))
    ?.slice(prefix.length);
}

runCli("bootstrap-invitation", async () => {
  const args = process.argv.slice(2);
  const database = DATABASE_NAMES[parseTarget(args)];
  assertSafeLocalTarget(database);

  const tenantSlug = option(args, "tenant") ?? "";
  const email = normalizeEmail(option(args, "email"));
  const displayName = normalizeDisplayName(option(args, "name"));
  if (
    !/^[a-z0-9-]{1,64}$/.test(tenantSlug) ||
    email === null ||
    displayName === null
  ) {
    throw new Error(
      'Give --tenant=<department slug>, --email=<address> and --name="<full name>".',
    );
  }
  const baseUrl = new URL(
    process.env.LW_AUTH_BASE_URL ?? "http://127.0.0.1:3000",
  ).origin;
  const mailboxDirectory = path.resolve(
    appDirectory,
    process.env.LW_MAILBOX_DIR ?? "../.local/mailbox",
  );

  const pool = new pg.Pool({
    ...connectionConfig("migrator", database),
    max: 1,
  });
  try {
    const result = await createBootstrapInvitation(
      drizzle(pool, { schema }),
      {
        tenantSlug,
        email,
        displayName,
        alsoAttorney: args.includes("--attorney"),
      },
      { mailer: new DevMailboxMailer(mailboxDirectory), baseUrl },
    );
    if (!result.emailSent) {
      throw new Error(
        `The invitation was created but its email could not be written to ${mailboxDirectory}.`,
      );
    }
    console.log(
      `Invitation created for ${email}. Open the newest .eml file in ${mailboxDirectory} and follow its link; it works once and expires in 7 days.`,
    );
  } finally {
    await pool.end();
  }
});
