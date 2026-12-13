/**
 * Fixed-window abuse limits for the sign-in server actions (ADR-003).
 * Runs as lw_identity. One parameterized statement counts the attempt and
 * starts a new window when the previous one has ended, so concurrent requests
 * cannot both slip under the limit.
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { RuntimeDatabase } from "../db/tenant-context";
import type { RateRule } from "./policy";

/** Rule name plus a SHA-256 digest: raw emails and addresses are never stored. */
export function rateLimitKey(rule: RateRule, subject: string): string {
  const digest = createHash("sha256")
    .update(subject.trim().toLowerCase(), "utf8")
    .digest("hex");
  return `${rule.name}:${digest}`;
}

/**
 * Records one attempt against `rule` for `subject` and reports whether it is
 * within the limit. Over-limit attempts are still counted.
 */
export async function consumeRateLimit(
  db: RuntimeDatabase,
  rule: RateRule,
  subject: string,
  now: Date = new Date(),
): Promise<boolean> {
  const key = rateLimitKey(rule, subject);
  const windowStart = new Date(now.getTime() - rule.windowSeconds * 1000);
  const result = await db.execute<{ count: number }>(sql`
    insert into identity.rate_limits as counter (key, count, window_started_at)
    values (${key}, 1, ${now})
    on conflict (key) do update set
      count = case
        when counter.window_started_at <= ${windowStart} then 1
        else counter.count + 1
      end,
      window_started_at = case
        when counter.window_started_at <= ${windowStart} then ${now}
        else counter.window_started_at
      end
    returning count`);
  const count = result.rows[0]?.count;
  return typeof count === "number" && count <= rule.max;
}
