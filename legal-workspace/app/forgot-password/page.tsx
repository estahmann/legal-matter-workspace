import type { Metadata } from "next";
import { AuthShell } from "@/components/ui/shells";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = {
  title: "Forgot your password · Legal Workspaces",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      intro="Enter the email address you sign in with. We'll send you a link to choose a new password."
      statement="Your matters, contracts and deadlines, as you left them. New work logged as it arrives, finished work cleared away."
      statementDetail="Changing your password signs you out everywhere else. Your two-step verification stays the same."
    >
      <ForgotForm />
    </AuthShell>
  );
}
