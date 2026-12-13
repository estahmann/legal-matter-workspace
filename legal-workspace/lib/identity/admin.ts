/**
 * Legal Administrator services (LW-004). Everything runs as lw_app inside a
 * verified tenant context. Writes go through the reviewed SECURITY DEFINER
 * functions, which take the actor and tenant from that context and re-check
 * the Legal Administrator role; reads are limited by row-level security.
 */
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  invitations,
  membershipRoles,
  securityEvents,
  tenantMemberships,
  users,
  type LegalRole,
  type SecurityEventType,
} from "../db/schema";
import {
  withTenantContext,
  type RuntimeDatabase,
  type TenantContextRequest,
} from "../db/tenant-context";
import { IdentityError } from "./errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function requireUuid(value: unknown): string {
  if (!isUuid(value)) throw new IdentityError("invalid_target");
  return value;
}

export async function revokeInvitation(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
  invitationId: unknown,
): Promise<void> {
  const id = requireUuid(invitationId);
  await withTenantContext(appDb, context, (tx) =>
    tx.execute(sql`select app.revoke_invitation(${id}::uuid)`),
  );
}

export async function revokeMembership(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
  userId: unknown,
): Promise<void> {
  const id = requireUuid(userId);
  await withTenantContext(appDb, context, (tx) =>
    tx.execute(sql`select app.revoke_membership(${id}::uuid)`),
  );
}

export async function resetTwoFactor(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
  userId: unknown,
): Promise<void> {
  const id = requireUuid(userId);
  await withTenantContext(appDb, context, (tx) =>
    tx.execute(sql`select app.reset_two_factor(${id}::uuid)`),
  );
}

/** The signed-in person's roles in the current tenant. */
export async function currentRoles(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
): Promise<LegalRole[]> {
  const rows = await withTenantContext(appDb, context, (tx) =>
    tx
      .select({ role: membershipRoles.role })
      .from(membershipRoles)
      .where(
        and(
          eq(membershipRoles.tenantId, context.tenantId),
          eq(membershipRoles.userId, context.userId),
        ),
      ),
  );
  return rows.map((row) => row.role);
}

/** Active members of the current tenant (for the handover notice). */
export async function activeMemberCount(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
): Promise<number> {
  const [row] = await withTenantContext(appDb, context, (tx) =>
    tx
      .select({ members: count() })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, context.tenantId),
          eq(tenantMemberships.status, "active"),
        ),
      ),
  );
  return row?.members ?? 0;
}

export interface Member {
  readonly userId: string;
  readonly displayName: string;
  readonly email: string;
  readonly roles: readonly LegalRole[];
  readonly joinedAt: Date;
}

export interface OpenInvitation {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly LegalRole[];
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly expired: boolean;
}

export interface ActivityEntry {
  readonly id: number;
  readonly occurredAt: Date;
  readonly eventType: SecurityEventType;
  readonly actorName: string | null;
  readonly subjectName: string | null;
}

export interface PeopleOverview {
  readonly members: readonly Member[];
  readonly invitations: readonly OpenInvitation[];
  readonly activity: readonly ActivityEntry[];
}

const ACTIVITY_LIMIT = 25;

/**
 * Members, open invitations and recent access activity for the People page.
 * Activity is visible to the tenant's Legal Administrators only (row-level
 * security returns nothing to anyone else).
 */
export async function loadPeopleOverview(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
  now: Date = new Date(),
): Promise<PeopleOverview> {
  const actor = alias(users, "actor");
  const subject = alias(users, "subject");
  return withTenantContext(appDb, context, async (tx) => {
    const memberRows = await tx
      .select({
        userId: users.id,
        displayName: users.displayName,
        email: users.email,
        joinedAt: tenantMemberships.createdAt,
      })
      .from(tenantMemberships)
      .innerJoin(users, eq(users.id, tenantMemberships.userId))
      .where(
        and(
          eq(tenantMemberships.tenantId, context.tenantId),
          eq(tenantMemberships.status, "active"),
        ),
      )
      .orderBy(users.displayName, users.id);
    const roleRows = await tx
      .select({ userId: membershipRoles.userId, role: membershipRoles.role })
      .from(membershipRoles)
      .where(eq(membershipRoles.tenantId, context.tenantId));
    const invitationRows = await tx
      .select({
        id: invitations.id,
        email: invitations.email,
        displayName: invitations.displayName,
        roles: invitations.roles,
        createdAt: invitations.createdAt,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.tenantId, context.tenantId),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      )
      .orderBy(desc(invitations.createdAt));
    const activityRows = await tx
      .select({
        id: securityEvents.id,
        occurredAt: securityEvents.occurredAt,
        eventType: securityEvents.eventType,
        actorName: actor.displayName,
        subjectName: subject.displayName,
      })
      .from(securityEvents)
      .leftJoin(actor, eq(actor.id, securityEvents.actorUserId))
      .leftJoin(subject, eq(subject.id, securityEvents.subjectUserId))
      .where(eq(securityEvents.tenantId, context.tenantId))
      .orderBy(desc(securityEvents.occurredAt), desc(securityEvents.id))
      .limit(ACTIVITY_LIMIT);

    const rolesByUser = new Map<string, LegalRole[]>();
    for (const row of roleRows) {
      const list = rolesByUser.get(row.userId) ?? [];
      list.push(row.role);
      rolesByUser.set(row.userId, list);
    }
    return {
      members: memberRows.map((row) => ({
        ...row,
        roles: rolesByUser.get(row.userId) ?? [],
      })),
      invitations: invitationRows.map((row) => ({
        ...row,
        expired: row.expiresAt.getTime() <= now.getTime(),
      })),
      activity: activityRows,
    };
  });
}
