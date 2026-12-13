"use client";

import { useActionState } from "react";
import {
  PASSWORD_HINT,
  PASSWORD_PROBLEMS,
} from "@/components/password-messages";
import { RecoveryCodeList } from "@/components/recovery-codes";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  changePasswordAction,
  newRecoveryCodesAction,
  type ChangePasswordState,
  type RecoveryCodesState,
} from "./actions";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState<ChangePasswordState, FormData>(
    changePasswordAction,
    { status: "idle" },
  );
  const problem = state.status === "problem" ? state.problem : null;
  return (
    <form
      action={formAction}
      className="flex max-w-md flex-col gap-5"
      noValidate
    >
      {state.status === "changed" ? (
        <Alert tone="success" title="Your password is changed.">
          You&apos;re still signed in here. Any other sessions were ended.
        </Alert>
      ) : null}
      <Field
        id="current"
        name="current"
        type="password"
        label="Current password"
        autoComplete="current-password"
        error={
          problem === "wrong_password" ? "That password isn't right." : null
        }
        required
      />
      <Field
        id="password"
        name="password"
        type="password"
        label="New password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        error={
          problem === "too_short" || problem === "too_long"
            ? PASSWORD_PROBLEMS[problem]
            : null
        }
        required
      />
      <Field
        id="confirmation"
        name="confirmation"
        type="password"
        label="Type the new password again"
        autoComplete="new-password"
        error={problem === "mismatch" ? PASSWORD_PROBLEMS.mismatch : null}
        required
      />
      <div>
        <SubmitButton pendingLabel="Saving…">Change password</SubmitButton>
      </div>
    </form>
  );
}

export function NewRecoveryCodesForm() {
  const [state, formAction] = useActionState<RecoveryCodesState, FormData>(
    newRecoveryCodesAction,
    { status: "idle" },
  );
  if (state.status === "created") {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title="You have new recovery codes.">
          Your old codes no longer work. Save these now; you won&apos;t see them
          again.
        </Alert>
        <RecoveryCodeList codes={state.codes} />
      </div>
    );
  }
  return (
    <form
      action={formAction}
      className="flex max-w-md flex-col gap-5"
      noValidate
    >
      <Field
        id="codes-password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        hint="Your current recovery codes stop working when you get new ones."
        error={
          state.status === "wrong_password"
            ? "That password isn't right."
            : null
        }
        required
      />
      <div>
        <SubmitButton variant="secondary" pendingLabel="Creating…">
          Get new recovery codes
        </SubmitButton>
      </div>
    </form>
  );
}
