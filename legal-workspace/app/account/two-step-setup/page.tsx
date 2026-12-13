import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/ui/shells";
import { requireSignedIn } from "@/lib/auth/session";
import { TwoStepSetup } from "./setup";

export const metadata: Metadata = {
  title: "Set up two-step verification · Legal Workspaces",
};

export default async function TwoStepSetupPage() {
  const session = await requireSignedIn();
  if (session.twoFactorEnabled) redirect("/workspace");
  return (
    <AppShell displayName={session.displayName}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7">
        <div>
          <p className="text-sm text-ink-muted">
            Welcome, {session.displayName}
          </p>
          <h1 className="mt-1 text-3xl font-semibold">
            Set up two-step verification
          </h1>
          <p className="mt-2 leading-relaxed text-ink-muted">
            Everyone in Legal Workspaces uses it. It takes about two minutes and
            you&apos;ll need your phone. Until it&apos;s set up, you can&apos;t
            open your department.
          </p>
        </div>
        <TwoStepSetup />
      </div>
    </AppShell>
  );
}
