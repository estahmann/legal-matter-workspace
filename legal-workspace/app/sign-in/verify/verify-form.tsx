"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { CodeKind } from "@/lib/auth/flows";
import { verifyCodeAction, type CodeState } from "../actions";
import { signInMessage } from "../messages";

const INITIAL: CodeState = { problem: null };

/**
 * The kind of code comes from the URL, not from client state, so a person
 * without JavaScript can still switch to a recovery code: the emergency path
 * must not depend on a script running.
 */
export function VerifyForm({ codeKind }: { readonly codeKind: CodeKind }) {
  const [state, formAction] = useActionState(verifyCodeAction, INITIAL);
  const recovery = codeKind === "recovery";
  const message = state.problem === null ? null : signInMessage(state.problem);
  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {message ? (
        <Alert tone="error" title={message.title}>
          {message.body}
          {state.problem === "start_again" ? (
            <>
              {" "}
              <Link href="/sign-in" className="font-semibold underline">
                Start again
              </Link>
            </>
          ) : null}
        </Alert>
      ) : null}
      <p className="leading-relaxed text-ink-muted">
        {recovery
          ? "Enter one of the recovery codes you saved when you set up two-step verification."
          : "Open your authenticator app and enter the six-digit code for Legal Workspaces."}
      </p>
      <input type="hidden" name="codeKind" value={codeKind} />
      <Field
        id="code"
        name="code"
        label={recovery ? "Recovery code" : "Six-digit code"}
        hint={
          recovery ? "Each recovery code works only once." : "Spaces are fine."
        }
        inputMode={recovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={64}
        required
        mono
      />
      <SubmitButton pendingLabel="Checking…">Sign in</SubmitButton>
      <div className="flex flex-wrap justify-between gap-3 text-sm">
        <Link
          href={
            recovery ? "/sign-in/verify" : "/sign-in/verify?method=recovery"
          }
          replace
          className="text-accent underline"
        >
          {recovery
            ? "Use my authenticator app"
            : "Use a recovery code instead"}
        </Link>
        <Link href="/sign-in" className="text-accent underline">
          Start again
        </Link>
      </div>
    </form>
  );
}
