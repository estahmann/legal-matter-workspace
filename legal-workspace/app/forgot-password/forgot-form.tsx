"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { PASSWORD_RESET_LIFETIME_SECONDS } from "@/lib/auth/policy";
import { forgotPasswordAction, type ForgotState } from "./actions";

const INITIAL: ForgotState = { status: "idle" };
const LINK_MINUTES = PASSWORD_RESET_LIFETIME_SECONDS / 60;

export function ForgotForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, INITIAL);
  if (state.status === "sent") {
    return (
      <div className="flex flex-col gap-5">
        <Alert tone="success" title="Check your email.">
          If {state.email} belongs to an account, we&apos;ve sent it a link to
          choose a new password. The link works once, for {LINK_MINUTES}{" "}
          minutes.
        </Alert>
        <p className="text-sm leading-relaxed text-ink-muted">
          No email after a few minutes? Check your junk folder, make sure you
          used the address your invitation was sent to, or ask your Legal
          Administrator.
        </p>
        <Link href="/sign-in" className="text-accent underline">
          Back to sign in
        </Link>
      </div>
    );
  }
  const email = state.status === "idle" ? "" : state.email;
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.status === "rate_limited" ? (
        <Alert tone="error" title="Too many requests.">
          Wait a few minutes, then try again.
        </Alert>
      ) : null}
      <Field
        id="email"
        name="email"
        type="email"
        label="Email address"
        autoComplete="username"
        required
        defaultValue={email}
        error={
          state.status === "invalid_email"
            ? "Enter an email address, like name@example.com."
            : null
        }
      />
      <SubmitButton pendingLabel="Sending…">Send me a link</SubmitButton>
      <Link href="/sign-in" className="text-sm text-accent underline">
        Back to sign in
      </Link>
    </form>
  );
}
