import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui/shells";
import { currentSession, hasSignInChallenge } from "@/lib/auth/session";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = {
  title: "Enter your code · Legal Workspaces",
};

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if ((await currentSession()) !== null) redirect("/workspace");
  if (!(await hasSignInChallenge())) redirect("/sign-in");
  // Only the exact value selects recovery codes; anything else is the default.
  const { method } = await searchParams;
  const codeKind = method === "recovery" ? "recovery" : "authenticator";
  return (
    <AuthShell
      title="Enter your code"
      statement="One more step keeps client information safe."
      statementDetail="A password alone can be guessed or stolen. The code from your phone shows it's really you."
    >
      {/* Keyed by kind so switching clears any message from the other kind. */}
      <VerifyForm key={codeKind} codeKind={codeKind} />
      <div className="border-t border-line pt-5 text-sm leading-relaxed text-ink-muted">
        <p className="font-semibold text-ink">
          Lost your phone and your recovery codes?
        </p>
        <p className="mt-1">
          Ask your Legal Administrator to reset your two-step verification. They
          will confirm who you are before they do, and you&apos;ll set it up
          again the next time you sign in.
        </p>
      </div>
    </AuthShell>
  );
}
