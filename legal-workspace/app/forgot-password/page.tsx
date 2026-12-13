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
      statement="Matters, contracts and deadlines for your legal department, in one place."
      statementDetail="Changing your password signs you out everywhere else. Your two-step verification stays the same."
    >
      <ForgotForm />
    </AuthShell>
  );
}
