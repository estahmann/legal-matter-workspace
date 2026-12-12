/**
 * Invitations (LW-004, ADR-003). Creating one runs as lw_app inside a
 * verified tenant context; describing and accepting one run as lw_identity
 * before any session exists. The database functions re-check every rule
 * (role combinations, expiry, single use, membership), so these services
 * only prepare inputs, call them and send the email.
 */
import { eq, sql } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { users, type LegalRole } from "../db/schema";
import {
  withTenantContext,
  type RuntimeDatabase,
  type TenantContextRequest,
} from "../db/tenant-context";
import { invitationEmail } from "../auth/emails";
import type { Mailer } from "../auth/mailer";
import { INVITATION_LIFETIME_DAYS } from "../auth/policy";
import { IdentityError } from "./errors";
import {
  firstRow,
  readBoolean,
  readRoles,
  readString,
} from "./rows";
import { hashToken, issueToken, isWellFormedToken } from "./tokens";
import { passwordProblem } from "./validation";

export interface NewInvitation {
  /** Already normalized by lib/identity/validation.ts. */
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly LegalRole[];
}

export interface InvitationDelivery {
  readonly mailer: Mailer;
  readonly baseUrl: string;
  readonly now?: Date;
}

export interface CreatedInvitation {
  readonly invitationId: string;
  /** False when the invitation exists but its email could not be sent. */
  readonly emailSent: boolean;
}

export function invitationLink(baseUrl: string, token: string): string {
  const url = new URL("/invitation", baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

function textArray(values: readonly string[]) {
  return sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;
}

export async function createInvitation(
  appDb: RuntimeDatabase,
  context: TenantContextRequest,
  invitation: NewInvitation,
  delivery: InvitationDelivery,
): Promise<CreatedInvitation> {
  const now = delivery.now ?? new Date();
  const expiresAt = new Date(
    now.getTime() + INVITATION_LIFETIME_DAYS * 24 * 60 * 60 * 1000,
  );
  const issued = issueToken();
  const created = await withTenantContext(appDb, context, async (tx) => {
    const result = await tx.execute(sql`
      select
        app.create_invitation(${invitation.email}, ${invitation.displayName},
          ${textArray(invitation.roles)}, ${issued.hash}, ${expiresAt}) as id,
        (select tenant.name from app.tenants as tenant
          where tenant.id = ${context.tenantId}::uuid) as tenant_name,
        (select person.display_name from identity.users as person
          where person.id = ${context.userId}::uuid) as inviter_name`);
    const row = firstRow(result.rows);
    return {
      invitationId: readString(row, "id"),
      tenantName: readString(row, "tenant_name"),
      inviterName: readString(row, "inviter_name"),
    };
  });

  const emailSent = await delivery.mailer
    .send(
      invitationEmail({
        to: invitation.email,
        inviteeName: invitation.displayName,
        tenantName: created.tenantName,
        roles: invitation.roles,
        inviterName: created.inviterName,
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

export type InvitationView =
  | {
      readonly status: "pending";
      readonly tenantName: string;
      readonly email: string;
      readonly displayName: string;
      readonly roles: readonly LegalRole[];
      readonly hasAccount: boolean;
    }
  | { readonly status: "accepted" | "revoked" | "expired" | "unknown" };

const CLOSED_STATUSES = new Set(["accepted", "revoked", "expired"] as const);

function isClosedStatus(
  value: string,
): value is "accepted" | "revoked" | "expired" {
  return (CLOSED_STATUSES as ReadonlySet<string>).has(value);
}

export async function describeInvitation(
  identityDb: RuntimeDatabase,
  token: unknown,
): Promise<InvitationView> {
  if (!isWellFormedToken(token)) return { status: "unknown" };
  const result = await identityDb.execute(
    sql`select * from identity.invitation_for_token(${hashToken(token)})`,
  );
  const row = result.rows[0];
  if (row === undefined) return { status: "unknown" };
  const status = readString(row, "status");
  if (status === "pending") {
    return {
      status,
      tenantName: readString(row, "tenant_name"),
      email: readString(row, "email"),
      displayName: readString(row, "display_name"),
      roles: readRoles(row, "roles"),
      hasAccount: readBoolean(row, "has_account"),
    };
  }
  if (isClosedStatus(status)) return { status };
  return { status: "unknown" };
}

export interface NewAccountAcceptance {
  readonly token: unknown;
  readonly displayName: string;
  readonly password: string;
}

/**
 * Creates the person's account from a pending invitation. Returns the
 * invited email so the caller can sign the person in.
 */
export async function acceptInvitationWithNewAccount(
  identityDb: RuntimeDatabase,
  acceptance: NewAccountAcceptance,
): Promise<{ userId: string; email: string }> {
  if (!isWellFormedToken(acceptance.token)) {
    throw new IdentityError("invalid_invitation");
  }
  if (passwordProblem(acceptance.password) !== null) {
    throw new IdentityError("invalid_input");
  }
  const tokenHash = hashToken(acceptance.token);
  const passwordHash = await hashPassword(acceptance.password);
  const result = await identityDb.execute(sql`
    select identity.accept_invitation_new_account(
      ${tokenHash}, ${acceptance.displayName}, ${passwordHash}) as user_id`);
  const userId = readString(firstRow(result.rows), "user_id");
  // A separate statement: the one above cannot see the row its own function
  // inserted, because a statement reads from a snapshot taken when it began.
  const [person] = await identityDb
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId));
  if (person === undefined) throw new IdentityError("invalid_invitation");
  return { userId, email: person.email };
}

/** For a signed-in person who already has an account and two-step verification. */
export async function acceptInvitationWithExistingAccount(
  identityDb: RuntimeDatabase,
  acceptance: { readonly token: unknown; readonly userId: string },
): Promise<{ tenantId: string }> {
  if (!isWellFormedToken(acceptance.token)) {
    throw new IdentityError("invalid_invitation");
  }
  const result = await identityDb.execute(sql`
    select identity.accept_invitation_existing_account(
      ${hashToken(acceptance.token)}, ${acceptance.userId}::uuid) as tenant_id`);
  return { tenantId: readString(firstRow(result.rows), "tenant_id") };
}
