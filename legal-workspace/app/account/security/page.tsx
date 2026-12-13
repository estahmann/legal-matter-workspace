import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/ui/shells";
import { requireVerified } from "@/lib/auth/session";
import { ChangePasswordForm, NewRecoveryCodesForm } from "./forms";

export const metadata: Metadata = {
  title: "Sign-in and security · Legal Workspaces",
};

const section =
  "flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6";

export default async function SecurityPage() {
  const session = await requireVerified();
  return (
    <AppShell displayName={session.displayName}>
      <div>
        <Link href="/workspace" className="text-sm text-accent underline">
          Back to your workspace
        </Link>
        <h1 className="mt-2 text-3xl font-medium">Sign-in and security</h1>
        <p className="mt-2 text-ink-muted">
          Signed in as {session.email}. Two-step verification is on for your
          account.
        </p>
      </div>
      <section className={section} aria-labelledby="password-heading">
        <h2
          id="password-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Change your password
        </h2>
        <ChangePasswordForm />
      </section>
      <section className={section} aria-labelledby="codes-heading">
        <h2
          id="codes-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Recovery codes
        </h2>
        <p className="text-ink-muted">
          Used up some codes, or worried someone has seen them? Get a new set.
        </p>
        <NewRecoveryCodesForm />
      </section>
      <section className={section} aria-labelledby="phone-heading">
        <h2
          id="phone-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          New phone?
        </h2>
        <p className="text-ink-muted">
          Most authenticator apps can move your accounts to a new phone. If
          yours can&apos;t, or you&apos;ve lost your phone, sign in with a
          recovery code and ask your Legal Administrator to reset your two-step
          verification so you can set it up again.
        </p>
      </section>
    </AppShell>
  );
}
