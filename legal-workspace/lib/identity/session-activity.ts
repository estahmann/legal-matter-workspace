/**
 * Session limits (user decision, December 12, 2026): signed out after 30
 * minutes without activity or 8 hours after signing in, whichever is first.
 *
 * Better Auth fixes expires_at at sign-in (the 8-hour limit; refresh is
 * disabled). This module adds the idle limit from sessions.last_active_at,
 * which it records at most once a minute. An ended session is deleted, so
 * it cannot be used again even if the cookie is replayed. Runs as lw_identity.
 */
import { and, eq, lte } from "drizzle-orm";
import { sessions } from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import {
  SESSION_ABSOLUTE_SECONDS,
  SESSION_IDLE_SECONDS,
  SESSION_REFRESH_SECONDS,
} from "../auth/policy";

export type SessionActivity = "active" | "ended";

export async function touchSession(
  identityDb: RuntimeDatabase,
  sessionId: string,
  now: Date = new Date(),
): Promise<SessionActivity> {
  const [session] = await identityDb
    .select({
      lastActiveAt: sessions.lastActiveAt,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  if (session === undefined) return "ended";

  const nowMs = now.getTime();
  const idle =
    nowMs - session.lastActiveAt.getTime() >= SESSION_IDLE_SECONDS * 1000;
  const tooOld =
    nowMs - session.createdAt.getTime() >= SESSION_ABSOLUTE_SECONDS * 1000 ||
    session.expiresAt.getTime() <= nowMs;
  if (idle || tooOld) {
    await identityDb.delete(sessions).where(eq(sessions.id, sessionId));
    return "ended";
  }

  const refreshBefore = new Date(nowMs - SESSION_REFRESH_SECONDS * 1000);
  if (session.lastActiveAt <= refreshBefore) {
    await identityDb
      .update(sessions)
      .set({ lastActiveAt: now })
      .where(
        and(
          eq(sessions.id, sessionId),
          lte(sessions.lastActiveAt, refreshBefore),
        ),
      );
  }
  return "active";
}
