"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { signInAction, type SignInState } from "./actions";
import { signInMessage } from "./messages";

const INITIAL: SignInState = { problem: null, email: "" };

export function SignInForm() {
  const [state, formAction] = useActionState(signInAction, INITIAL);
  const message = state.problem === null ? null : signInMessage(state.problem);
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {message ? (
        <Alert tone="error" title={message.title}>
          {message.body}
        </Alert>
      ) : null}
      <Field
        id="email"
        name="email"
        type="email"
        label="Email address"
        autoComplete="username"
        required
        defaultValue={state.email}
      />
      <div className="flex flex-col gap-1.5">
        <Field
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          required
        />
        <Link
          href="/forgot-password"
          className="self-start text-sm text-accent underline"
        >
          Forgot your password?
        </Link>
      </div>
      <SubmitButton pendingLabel="Checking…">Continue</SubmitButton>
    </form>
  );
}
