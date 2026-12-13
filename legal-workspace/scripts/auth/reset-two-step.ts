/**
 * Operator tool: reset a person's two-step verification when no Legal
 * Administrator may (access policy, "Two-step verification reset"): the
 * department's only Legal Administrator, or a member of more than one
 * department. Everyone else asks their Legal Administrator.
 *
 * Usage (from legal-workspace/):
 *   npm run auth:reset-two-step -- --email=avery.quinn@harborview.test \
 *     --identity-confirmed [--database=dev|test]
 *
 * First confirm who is asking, for example in person or on a video call, just
 * as a Legal Administrator must; --identity-confirmed says you did. Local
 * development only: loopback database and project database names. Notices go
 * to the private development mailbox (default ../.local/mailbox). Prints no
 * secret, code or link.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { DevMailboxMailer } from "../../lib/auth/mailer";
import * as schema from "../../lib/db/schema";
import { dispatchNotifications } from "../../lib/identity/notifications";
import { operatorResetTwoFactor } from "../../lib/identity/operator-reset";
import { normalizeEmail } from "../../lib/identity/validation";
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

runCli("reset-two-step", async () => {
  const args = process.argv.slice(2);
  const database = DATABASE_NAMES[parseTarget(args)];
  assertSafeLocalTarget(database);

  const email = normalizeEmail(option(args, "email"));
  if (email === null) throw new Error("Give --email=<address>.");
  if (!args.includes("--identity-confirmed")) {
    throw new Error(
      "Confirm who you are speaking to first, for example in person or on a video call. Then add --identity-confirmed.",
    );
  }
  const mailboxDirectory = path.resolve(
    appDirectory,
    process.env.LW_MAILBOX_DIR ?? "../.local/mailbox",
  );

  const pool = new pg.Pool({
    ...connectionConfig("migrator", database),
    max: 1,
  });
  try {
    const db = drizzle(pool, { schema });
    const { departments } = await operatorResetTwoFactor(db, email);
    const told =
      departments.length === 0
        ? "They belong to no department, so no Legal Administrator was told."
        : `Legal Administrators told in: ${departments.join("; ")}.`;
    console.log(
      `Two-step verification was reset for ${email}. Their sessions ended; they set it up again the next time they sign in. ${told}`,
    );
    // The reset is committed; notices that fail to send stay queued.
    const { sent, failed } = await dispatchNotifications(
      db,
      new DevMailboxMailer(mailboxDirectory),
    );
    console.log(
      `Notices written to ${mailboxDirectory}: ${sent}${failed > 0 ? `; ${failed} failed and stay queued` : ""}.`,
    );
  } finally {
    await pool.end();
  }
});
