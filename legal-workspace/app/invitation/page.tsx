import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { AuthShell } from "@/components/ui/shells";
import { authServices } from "@/lib/auth/server";
import { currentSession } from "@/lib/auth/session";
import { describeInvitation } from "@/lib/identity/invitations";
import { describeRoles } from "@/lib/identity/roles";
import { isWellFormedToken } from "@/lib/identity/tokens";
import { JoinForm, NewAccountForm } from "./forms";

export const metadata: Metadata = {
  title: "Your invitation · Legal Workspaces",
};

const STATEMENT =
  "Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away.";

function Closed({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <AuthShell
      title="Your invitation"
      statement={STATEMENT}
      statementDetail="Only people a Legal Administrator invites can join a department."
    >
      <Alert tone="error" title={title}>
        {children}
      </Alert>
    </AuthShell>
  );
}

export default async function InvitationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await searchParams;
  if (!isWellFormedToken(token)) {
    return (
      <Closed title="This invitation link isn't valid.">
        Check that you opened the whole link from your invitation email.
      </Closed>
    );
  }
  const invitation = await describeInvitation(authServices().identityDb, token);
  switch (invitation.status) {
    case "unknown":
      return (
        <Closed title="This invitation link isn't valid.">
          Check that you opened the whole link from your invitation email.
        </Closed>
      );
    case "accepted":
      return (
        <Closed title="This invitation has already been used.">
          <Link href="/sign-in" className="font-semibold underline">
            Sign in
          </Link>{" "}
          to continue.
        </Closed>
      );
    case "revoked":
      return (
        <Closed title="This invitation was withdrawn.">
          If you think that&apos;s a mistake, ask your Legal Administrator.
        </Closed>
      );
    case "expired":
      return (
        <Closed title="This invitation has expired.">
          Invitations work for 7 days. Ask your Legal Administrator to send a
          new one.
        </Closed>
      );
    case "pending":
      break;
  }

  const intro = (
    <>
      You&apos;re invited to join{" "}
      <strong className="text-ink">{invitation.tenantName}</strong> as{" "}
      {describeRoles(invitation.roles)}.
    </>
  );
  const shell = (children: ReactNode) => (
    <AuthShell
      title="Join your legal department"
      intro={intro}
      statement={STATEMENT}
      statementDetail="You'll set up two-step verification next. It takes about two minutes and you'll need your phone."
    >
      {children}
    </AuthShell>
  );

  if (!invitation.hasAccount) {
    return shell(
      <NewAccountForm
        token={token}
        email={invitation.email}
        suggestedName={invitation.displayName}
      />,
    );
  }

  const session = await currentSession();
  if (session === null || !session.twoFactorEnabled) {
    return shell(
      <Alert tone="info" title="You already have a Legal Workspaces account.">
        <Link href="/sign-in" className="font-semibold text-accent underline">
          Sign in
        </Link>{" "}
        as {invitation.email}, then open this invitation link again.
      </Alert>,
    );
  }
  if (session.email !== invitation.email) {
    return shell(
      <Alert
        tone="error"
        title="This invitation is for a different email address."
      >
        It was sent to {invitation.email}, and you&apos;re signed in as{" "}
        {session.email}. Sign out, then open this link again.
      </Alert>,
    );
  }
  return shell(<JoinForm token={token} tenantName={invitation.tenantName} />);
}
