"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  PASSWORD_HINT,
  PASSWORD_PROBLEMS,
} from "@/components/password-messages";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { resetPasswordAction, type ResetState } from "./actions";

const INITIAL: ResetState = { problem: null };

export function ResetForm({ token }: { readonly token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, INITIAL);
  if (state.problem === "invalid_link") return <InvalidLink />;
  const passwordError =
    state.problem === "too_short" || state.problem === "too_long"
      ? PASSWORD_PROBLEMS[state.problem]
      : null;
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="token" value={token} />
      <Field
        id="password"
        name="password"
        type="password"
        label="New password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={passwordError}
        required
      />
      <Field
        id="confirmation"
        name="confirmation"
        type="password"
        label="Type it again"
        autoComplete="new-password"
        error={state.problem === "mismatch" ? PASSWORD_PROBLEMS.mismatch : null}
        required
      />
      <SubmitButton pendingLabel="Saving…">Save new password</SubmitButton>
    </form>
  );
}

export function InvalidLink() {
  return (
    <div className="flex flex-col gap-5">
      <Alert tone="error" title="This link can't be used.">
        Password links work once, for one hour. Ask for a new one.
      </Alert>
      <Link href="/forgot-password" className="text-accent underline">
        Send me a new link
      </Link>
    </div>
  );
}
