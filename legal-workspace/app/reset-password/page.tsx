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
      statement="Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away."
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
