/**
 * Account email content (LW-004). Plain text. Subjects are fixed strings, so
 * no stored value ever reaches a mail header, and stored values in bodies
 * have control characters removed. Times are stated explicitly in UTC because
 * the recipient's time zone is not known yet. Notices carry names, roles and
 * the department name only; they contain no links, codes or matter content
 * (access policy, "Keeping people informed").
 */
import type { LegalRole, NotificationKind } from "../db/schema";
import { describeRoles } from "../identity/roles";
import type { OutgoingEmail } from "./mailer";

const NEVER_ASKS =
  "Legal Workspaces never asks for your password, authenticator codes or recovery codes by email or phone.";

const utcFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  dateStyle: "long",
  timeStyle: "short",
  hourCycle: "h23",
});

export function formatUtc(date: Date): string {
  return `${utcFormat.format(date)} UTC`;
}

/** Stored text in a plain-text body: one line, no control characters. */
function clean(value: string): string {
  return value.replace(/\p{Cc}+/gu, " ").trim();
}

function body(...paragraphs: readonly string[]): string {
  return `${paragraphs.join("\n\n")}\n`;
}

export interface InvitationEmailInput {
  readonly to: string;
  readonly inviteeName: string;
  readonly tenantName: string;
  readonly roles: readonly LegalRole[];
  /** Null for an operator's first invitation into a department. */
  readonly inviterName: string | null;
  readonly acceptUrl: string;
  readonly expiresAt: Date;
}

export function invitationEmail(input: InvitationEmailInput): OutgoingEmail {
  const from =
    input.inviterName === null
      ? "You have been invited"
      : `${clean(input.inviterName)} invited you`;
  return {
    to: input.to,
    subject: "You're invited to Legal Workspaces",
    text: body(
      `Hello ${clean(input.inviteeName)},`,
      `${from} to join ${clean(input.tenantName)} in Legal Workspaces as ${describeRoles(input.roles)}.`,
      `To accept, open this link and follow the steps:\n${input.acceptUrl}`,
      `The link works once and expires on ${formatUtc(input.expiresAt)}. You will choose a password and set up two-step verification with an authenticator app.`,
      `If you did not expect this invitation, you can ignore this email. ${NEVER_ASKS}`,
    ),
  };
}

export interface PasswordResetEmailInput {
  readonly to: string;
  readonly name: string;
  readonly resetUrl: string;
  readonly expiresAt: Date;
}

export function passwordResetEmail(
  input: PasswordResetEmailInput,
): OutgoingEmail {
  return {
    to: input.to,
    subject: "Reset your Legal Workspaces password",
    text: body(
      `Hello ${clean(input.name)},`,
      `Someone asked to reset the password for your Legal Workspaces account. To choose a new password, open this link:\n${input.resetUrl}`,
      `The link works once and expires on ${formatUtc(input.expiresAt)}. Resetting your password signs you out everywhere; you will still need your authenticator app or a recovery code to sign in.`,
      `If you did not ask for this, you can ignore this email and your password will not change. ${NEVER_ASKS}`,
    ),
  };
}

export interface NoticeInput {
  readonly to: string;
  readonly recipientName: string;
  readonly kind: NotificationKind;
  readonly tenantName: string | null;
  readonly actorName: string | null;
  readonly subjectName: string | null;
  readonly roles: readonly LegalRole[] | null;
  readonly occurredAt: Date;
}

const NOTICE_SUBJECTS: Readonly<Record<NotificationKind, string>> = {
  member_joined: "A new member joined Legal Workspaces",
  member_access_revoked: "Access was removed in Legal Workspaces",
  member_two_factor_reset: "Two-step verification was reset for a member",
  administrator_handover: "Legal Workspaces has a new Legal Administrator",
  your_two_factor_reset: "Your two-step verification was reset",
  your_password_changed: "Your Legal Workspaces password was changed",
  your_two_factor_enabled: "Two-step verification is on for your account",
  your_recovery_codes_regenerated: "You have new recovery codes",
};

export function noticeEmail(input: NoticeInput): OutgoingEmail {
  const department = clean(input.tenantName ?? "your department");
  // Every in-app change has a named actor; only operator tooling has none.
  const actor = clean(input.actorName ?? "A Legal Workspaces operator");
  const subject = clean(input.subjectName ?? "A member");
  const when = formatUtc(input.occurredAt);
  const roles =
    input.roles === null || input.roles.length === 0
      ? "a member"
      : describeRoles(input.roles);
  const notYou = `If you don't recognize this change, contact your Legal Administrator. ${NEVER_ASKS}`;

  const message: Readonly<Record<NotificationKind, readonly string[]>> = {
    member_joined: [
      `${subject} accepted their invitation and joined ${department} as ${roles} on ${when}.`,
      "You can review members and pending invitations on the People page in Legal Workspaces.",
    ],
    member_access_revoked: [
      `${actor} removed ${subject}'s access to ${department} on ${when}.`,
      "You are receiving this because you are a Legal Administrator for the department.",
    ],
    member_two_factor_reset: [
      `${actor} reset two-step verification for ${subject} in ${department} on ${when}.`,
      `${subject} must sign in with their password and set up a new authenticator app.`,
    ],
    administrator_handover: [
      `${actor} joined ${department} as its Legal Administrator on ${when}, so you no longer manage Legal Workspaces for the department.`,
      "You keep your Attorney role and your access to your matters. Administrative tasks such as inviting people now go to the Legal Administrator.",
    ],
    your_two_factor_reset: [
      `${actor} reset two-step verification on your Legal Workspaces account on ${when}, and you were signed out everywhere.`,
      `Next time you sign in with your password, you will set up a new authenticator app and get new recovery codes. ${notYou}`,
    ],
    your_password_changed: [
      `The password for your Legal Workspaces account was changed on ${when}, and your other sessions were signed out.`,
      notYou,
    ],
    your_two_factor_enabled: [
      `Two-step verification was turned on for your Legal Workspaces account on ${when}.`,
      `Keep your recovery codes somewhere safe; each code works once. ${notYou}`,
    ],
    your_recovery_codes_regenerated: [
      `New recovery codes were created for your Legal Workspaces account on ${when}. Your earlier recovery codes no longer work.`,
      notYou,
    ],
  };

  return {
    to: input.to,
    subject: NOTICE_SUBJECTS[input.kind],
    text: body(`Hello ${clean(input.recipientName)},`, ...message[input.kind]),
  };
}
