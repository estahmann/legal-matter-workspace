import type { Metadata } from "next";
import { AuthShell } from "@/components/ui/shells";
import { isPasswordResetToken } from "@/lib/identity/validation";
import { InvalidLink, ResetForm } from "./reset-form";

export const metadata: Metadata = {
  title: "Choose a new password · Legal Workspaces",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await searchParams;
  return (
    <AuthShell
      title="Choose a new password"
      statement="Matters, contracts and deadlines for your legal department, in one place."
      statementDetail="Saving a new password signs you out everywhere else. Your two-step verification stays the same."
    >
      {isPasswordResetToken(token) ? (
        <ResetForm token={token} />
      ) : (
        <InvalidLink />
      )}
    </AuthShell>
  );
}
