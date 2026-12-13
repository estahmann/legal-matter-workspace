import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { AuthShell } from "@/components/ui/shells";
import { currentSession } from "@/lib/auth/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · Legal Workspaces" };

/** Fixed notices a redirect may ask for; anything else in the URL is ignored. */
const NOTICES = {
  "signed-out": { title: "You're signed out.", body: null },
  "password-reset": {
    title: "Your password is changed.",
    body: "Sign in with your new password. Any other sessions were ended.",
  },
} as const;

function isNotice(value: unknown): value is keyof typeof NOTICES {
  return typeof value === "string" && Object.hasOwn(NOTICES, value);
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await currentSession();
  if (session !== null) {
    redirect(
      session.twoFactorEnabled ? "/workspace" : "/account/two-step-setup",
    );
  }
  const { notice } = await searchParams;
  const shown = isNotice(notice) ? NOTICES[notice] : null;
  return (
    <AuthShell
      title="Sign in"
      intro="Use the email address your invitation was sent to."
      statement="Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away."
      statementDetail="Each department's information stays separate. Only people your Legal Administrator invites can sign in."
    >
      {shown ? (
        <Alert tone="success" title={shown.title}>
          {shown.body}
        </Alert>
      ) : null}
      <SignInForm />
      <div className="flex flex-col gap-2 border-t border-line pt-5 text-sm leading-relaxed text-ink-muted">
        <p>
          You&apos;ll also need the six-digit code from your authenticator app.
        </p>
        <p>
          For your security, you&apos;re signed out after 30 minutes without
          activity, and after 8 hours in any case.
        </p>
        <p>
          Invited but haven&apos;t set up your account? Open the link in your
          invitation email.
        </p>
      </div>
    </AuthShell>
  );
}
