/**
 * Operator two-step verification reset (access policy, "Two-step
 * verification reset"; migration 0004). For a person no Legal Administrator
 * may reset: a department's only Legal Administrator, or a member of more than
 * one department.
 *
 * Runs as lw_migrator from operator tooling (scripts/auth), never from the
 * application, and only after the operator has confirmed the person's
 * identity out of band. Like a Legal Administrator's reset, it removes the
 * authenticator and recovery codes and ends every session. It never changes
 * the password, roles, memberships or matter grants, and returns no secret.
 *
 * The events carry no actor. The account-level event (no department) is the
 * audit record and tells the person once; one event per active department
 * shows in that department's access activity and tells its other Legal
 * Administrators. The notice trigger turns events into queued notices.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import {
  securityEvents,
  sessions,
  tenantMemberships,
  tenants,
  twoFactors,
  users,
} from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";

export class OperatorResetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OperatorResetError";
  }
}

export interface OperatorResetResult {
  /** Departments whose Legal Administrators are told, by name. */
  readonly departments: readonly string[];
}

export async function operatorResetTwoFactor(
  migratorDb: RuntimeDatabase,
  /** Already normalized by lib/identity/validation.ts. */
  email: string,
): Promise<OperatorResetResult> {
  return migratorDb.transaction(async (tx) => {
    // Locks the person, as the in-app reset does, so a concurrent invitation
    // acceptance cannot add a membership the events would miss.
    const [person] = await tx
      .select({ id: users.id, enabled: users.twoFactorEnabled })
      .from(users)
      .where(eq(sql`lower(${users.email})`, email))
      .for("update");
    if (person === undefined) {
      throw new OperatorResetError("No account uses that email address.");
    }
    if (!person.enabled) {
      throw new OperatorResetError(
        "Two-step verification is not on for this account, so there is nothing to reset. The person can sign in with their password and set it up.",
      );
    }

    await tx.delete(twoFactors).where(eq(twoFactors.userId, person.id));
    await tx
      .update(users)
      .set({ twoFactorEnabled: false, updatedAt: sql`now()` })
      .where(eq(users.id, person.id));
    await tx.delete(sessions).where(eq(sessions.userId, person.id));

    const departments = await tx
      .select({ id: tenants.id, name: tenants.name })
      .from(tenantMemberships)
      .innerJoin(tenants, eq(tenants.id, tenantMemberships.tenantId))
      .where(
        and(
          eq(tenantMemberships.userId, person.id),
          eq(tenantMemberships.status, "active"),
        ),
      )
      .orderBy(asc(tenants.name));

    type NewEvent = typeof securityEvents.$inferInsert;
    const events: NewEvent[] = [
      { eventType: "two_factor_reset", subjectUserId: person.id },
      ...departments.map((department): NewEvent => ({
        eventType: "two_factor_reset",
        tenantId: department.id,
        subjectUserId: person.id,
      })),
    ];
    await tx.insert(securityEvents).values(events);
    return { departments: departments.map((department) => department.name) };
  });
}
