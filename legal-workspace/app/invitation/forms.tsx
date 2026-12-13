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
import {
  acceptWithExistingAccountAction,
  acceptWithNewAccountAction,
  type AcceptProblem,
  type AcceptState,
} from "./actions";

const INITIAL: AcceptState = { problem: null };

/** Refusals that end this invitation's use, explained with what to do next. */
function RefusalAlert({ problem }: { readonly problem: AcceptProblem | null }) {
  switch (problem) {
    case "closed":
      return (
        <Alert tone="error" title="This invitation can no longer be used.">
          Ask your Legal Administrator to send you a new one.
        </Alert>
      );
    case "account_exists":
      return (
        <Alert tone="error" title="You already have an account.">
          <Link href="/sign-in" className="font-semibold underline">
            Sign in
          </Link>
          , then open this invitation link again.
        </Alert>
      );
    case "already_member":
      return (
        <Alert
          tone="notice"
          title="You're already a member of this department."
        >
          <Link href="/workspace" className="font-semibold underline">
            Go to your workspace
          </Link>
        </Alert>
      );
    case "rate_limited":
      return (
        <Alert tone="error" title="Too many attempts.">
          Wait a while, then try again. If this keeps happening, ask your Legal
          Administrator.
        </Alert>
      );
    case "email_mismatch":
      return (
        <Alert
          tone="error"
          title="This invitation is for a different email address."
        >
          Sign out, then sign in with the address the invitation was sent to.
        </Alert>
      );
    default:
      return null;
  }
}

export function NewAccountForm({
  token,
  email,
  suggestedName,
}: {
  readonly token: string;
  readonly email: string;
  readonly suggestedName: string;
}) {
  const [state, formAction] = useActionState(
    acceptWithNewAccountAction,
    INITIAL,
  );
  const passwordError =
    state.problem === "too_short" || state.problem === "too_long"
      ? PASSWORD_PROBLEMS[state.problem]
      : null;
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <RefusalAlert problem={state.problem} />
      <input type="hidden" name="token" value={token} />
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">Email address</p>
        <p className="font-mono text-base">{email}</p>
      </div>
      <Field
        id="displayName"
        name="displayName"
        label="Your name, as colleagues will see it"
        autoComplete="name"
        defaultValue={suggestedName}
        maxLength={200}
        error={state.problem === "invalid_name" ? "Enter your name." : null}
        required
      />
      <Field
        id="password"
        name="password"
        type="password"
        label="Choose a password"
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
      <SubmitButton pendingLabel="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}

export function JoinForm({
  token,
  tenantName,
}: {
  readonly token: string;
  readonly tenantName: string;
}) {
  const [state, formAction] = useActionState(
    acceptWithExistingAccountAction,
    INITIAL,
  );
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <RefusalAlert problem={state.problem} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton pendingLabel="Joining…">Join {tenantName}</SubmitButton>
    </form>
  );
}
