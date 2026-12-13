/**
 * Sends queued access notices (access policy, "Keeping people informed").
 *
 * Notices are queued by a database trigger in the same transaction as the
 * security event, so a crash can delay a notice but never lose it. Sending
 * runs as lw_identity, which may only read the queue and record attempts:
 *   1. claim a batch (attempts + 1, last_attempt_at = now) with SKIP LOCKED,
 *      committing before any email is sent, so no transaction waits on mail;
 *   2. send each claimed notice and mark it sent.
 * A notice whose send fails is retried after NOTIFICATION_RETRY_SECONDS, up
 * to NOTIFICATION_MAX_ATTEMPTS. Delivery is at least once.
 */
import { and, asc, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { notifications, users } from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import { noticeEmail } from "../auth/emails";
import type { Mailer } from "../auth/mailer";
import {
  NOTIFICATION_BATCH_SIZE,
  NOTIFICATION_MAX_ATTEMPTS,
  NOTIFICATION_RETRY_SECONDS,
} from "../auth/policy";

export interface DispatchResult {
  readonly sent: number;
  readonly failed: number;
}

export async function dispatchNotifications(
  identityDb: RuntimeDatabase,
  mailer: Mailer,
  now: Date = new Date(),
): Promise<DispatchResult> {
  const retryBefore = new Date(
    now.getTime() - NOTIFICATION_RETRY_SECONDS * 1000,
  );
  const claimable = identityDb
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      and(
        isNull(notifications.sentAt),
        lt(notifications.attempts, NOTIFICATION_MAX_ATTEMPTS),
        or(
          isNull(notifications.lastAttemptAt),
          lte(notifications.lastAttemptAt, retryBefore),
        ),
      ),
    )
    .orderBy(asc(notifications.id))
    .limit(NOTIFICATION_BATCH_SIZE)
    .for("update", { skipLocked: true });

  const claimed = await identityDb
    .update(notifications)
    .set({
      attempts: sql`${notifications.attempts} + 1`,
      lastAttemptAt: now,
    })
    .where(inArray(notifications.id, claimable))
    .returning({
      id: notifications.id,
      recipientUserId: notifications.recipientUserId,
      kind: notifications.kind,
      tenantName: notifications.tenantName,
      actorDisplayName: notifications.actorDisplayName,
      subjectDisplayName: notifications.subjectDisplayName,
      roles: notifications.roles,
      createdAt: notifications.createdAt,
    });
  if (claimed.length === 0) return { sent: 0, failed: 0 };

  const recipients = await identityDb
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(users)
    .where(
      inArray(
        users.id,
        claimed.map((notice) => notice.recipientUserId),
      ),
    );
  const recipientById = new Map(
    recipients.map((person) => [person.id, person]),
  );

  let sent = 0;
  let failed = 0;
  for (const notice of claimed.sort((a, b) => a.id - b.id)) {
    const recipient = recipientById.get(notice.recipientUserId);
    if (recipient === undefined) {
      failed += 1;
      continue;
    }
    try {
      await mailer.send(
        noticeEmail({
          to: recipient.email,
          recipientName: recipient.displayName,
          kind: notice.kind,
          tenantName: notice.tenantName,
          actorName: notice.actorDisplayName,
          subjectName: notice.subjectDisplayName,
          roles: notice.roles,
          occurredAt: notice.createdAt,
        }),
      );
      await identityDb
        .update(notifications)
        .set({ sentAt: new Date() })
        .where(eq(notifications.id, notice.id));
      sent += 1;
    } catch {
      // Left unsent; the next dispatch after the retry interval tries again.
      failed += 1;
    }
  }
  return { sent, failed };
}
