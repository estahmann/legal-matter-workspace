/**
 * Operator bootstrap: the first invitation into a department (user decision,
 * December 12, 2026). The first person is always the department's Legal
 * Administrator, the person it chose to manage the system. Only for a
 * department with no members may the invitation also grant Attorney (the
 * one-attorney department); acceptance re-checks that in the database.
 *
 * Runs as lw_migrator from operator tooling (scripts/auth), never from the
 * application. The token goes only into the emailed link; nothing prints it.
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  invitations,
  securityEvents,
  tenantMemberships,
  tenants,
  type LegalRole,
} from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import { invitationEmail } from "../auth/emails";
import { INVITATION_LIFETIME_DAYS } from "../auth/policy";
import {
  invitationLink,
  type CreatedInvitation,
  type InvitationDelivery,
} from "./invitations";
import { issueToken } from "./tokens";

export interface BootstrapRequest {
  readonly tenantSlug: string;
  /** Already normalized by lib/identity/validation.ts. */
  readonly email: string;
  readonly displayName: string;
  /** Only for a department of one attorney. */
  readonly alsoAttorney: boolean;
}

export class BootstrapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BootstrapError";
  }
}

export async function createBootstrapInvitation(
  migratorDb: RuntimeDatabase,
  request: BootstrapRequest,
  delivery: InvitationDelivery,
): Promise<CreatedInvitation> {
  const now = delivery.now ?? new Date();
  const expiresAt = new Date(
    now.getTime() + INVITATION_LIFETIME_DAYS * 24 * 60 * 60 * 1000,
  );
  const roles: LegalRole[] = request.alsoAttorney
    ? ["attorney", "legal_administrator"]
    : ["legal_administrator"];
  const issued = issueToken();

  const created = await migratorDb.transaction(async (tx) => {
    const [tenant] = await tx
      .select({ id: tenants.id, name: tenants.name })
      .from(tenants)
      .where(eq(tenants.slug, request.tenantSlug))
      .for("update");
    if (tenant === undefined) {
      throw new BootstrapError(
        `No department has the slug "${request.tenantSlug}".`,
      );
    }
    if (request.alsoAttorney) {
      const [member] = await tx
        .select({ userId: tenantMemberships.userId })
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.tenantId, tenant.id),
            eq(tenantMemberships.status, "active"),
          ),
        )
        .limit(1);
      if (member !== undefined) {
        throw new BootstrapError(
          "This department already has members, so its system manager cannot also be invited as an Attorney. Invite the Legal Administrator role only.",
        );
      }
    }
    const [pending] = await tx
      .select({ id: invitations.id })
      .from(invitations)
      .where(
        and(
          eq(invitations.tenantId, tenant.id),
          eq(invitations.email, request.email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      )
      .limit(1);
    if (pending !== undefined) {
      throw new BootstrapError(
        "A pending invitation for this address already exists in this department. Use that one, or wait until it expires.",
      );
    }
    const [invitation] = await tx
      .insert(invitations)
      .values({
        tenantId: tenant.id,
        email: request.email,
        displayName: request.displayName,
        roles,
        tokenHash: issued.hash,
        invitedBy: null,
        expiresAt,
      })
      .returning({ id: invitations.id });
    if (invitation === undefined)
      throw new BootstrapError("The invitation was not created.");
    await tx
      .insert(securityEvents)
      .values({ eventType: "invitation_created", tenantId: tenant.id });
    return { invitationId: invitation.id, tenantName: tenant.name };
  });

  const emailSent = await delivery.mailer
    .send(
      invitationEmail({
        to: request.email,
        inviteeName: request.displayName,
        tenantName: created.tenantName,
        roles,
        inviterName: null,
        acceptUrl: invitationLink(delivery.baseUrl, issued.token),
        expiresAt,
      }),
    )
    .then(
      () => true,
      () => false,
    );
  return { invitationId: created.invitationId, emailSent };
}
