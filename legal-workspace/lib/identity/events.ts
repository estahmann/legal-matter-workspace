/**
 * Self-service security events from the sign-in flows, recorded through the
 * reviewed identity.record_security_event function (lw_identity). Recording
 * an event also queues any email notice it calls for (see notifications.ts).
 */
import { sql } from "drizzle-orm";
import type { RuntimeDatabase } from "../db/tenant-context";

export type SelfServiceEvent =
  | "sign_in"
  | "password_reset"
  | "password_changed"
  | "two_factor_enabled"
  | "recovery_codes_regenerated";

export async function recordSecurityEvent(
  identityDb: RuntimeDatabase,
  eventType: SelfServiceEvent,
  userId: string,
): Promise<void> {
  await identityDb.execute(
    sql`select identity.record_security_event(${eventType}, ${userId}::uuid)`,
  );
}
