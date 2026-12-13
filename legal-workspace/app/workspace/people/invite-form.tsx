"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { inviteAction, type InviteState } from "./actions";

export interface RoleOption {
  readonly value: string;
  readonly label: string;
  readonly description: string;
}

const INITIAL: InviteState = { status: "idle" };

export function InviteForm({
  roles,
  lifetimeDays,
}: {
  readonly roles: readonly RoleOption[];
  readonly lifetimeDays: number;
}) {
  const [state, formAction] = useActionState(inviteAction, INITIAL);
  const values =
    state.status === "problem"
      ? state
      : { name: "", email: "", roles: [] as readonly string[] };
  const problem = state.status === "problem" ? state.problem : null;
  return (
    <form
      action={formAction}
      // A fresh form after each invitation; kept values after a problem.
      key={state.status === "sent" ? `sent-${state.email}` : "form"}
      className="flex flex-col gap-5"
      noValidate
    >
      {state.status === "sent" && state.emailSent ? (
        <Alert tone="success" title={`Invitation sent to ${state.email}.`}>
          It works for {lifetimeDays} days. It appears under Invitations until
          they accept.
        </Alert>
      ) : null}
      {state.status === "sent" && !state.emailSent ? (
        <Alert
          tone="notice"
          title="The invitation was created, but its email couldn't be sent."
        >
          Invite {state.email} again to send a new email; that replaces this
          invitation.
        </Alert>
      ) : null}
      {problem === "already_member" ? (
        <Alert
          tone="error"
          title="That person is already a member of this department."
        >
          You can see their access under Members.
        </Alert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="invite-name"
          name="name"
          label="Name"
          autoComplete="off"
          maxLength={200}
          defaultValue={values.name}
          error={problem === "invalid_name" ? "Enter their name." : null}
          required
        />
        <Field
          id="invite-email"
          name="email"
          type="email"
          label="Work email address"
          autoComplete="off"
          maxLength={320}
          defaultValue={values.email}
          error={
            problem === "invalid_email"
              ? "Enter an email address, like name@example.com."
              : null
          }
          required
        />
      </div>
      <fieldset
        className="flex flex-col gap-2.5"
        aria-describedby={
          problem === "no_role" || problem === "administrator_attorney"
            ? "roles-error"
            : undefined
        }
      >
        <legend className="mb-1 text-sm font-medium">Roles</legend>
        {roles.map((role) => (
          <label
            key={role.value}
            className="flex cursor-pointer items-start gap-3"
          >
            <input
              type="checkbox"
              name="roles"
              value={role.value}
              defaultChecked={values.roles.includes(role.value)}
              className="mt-1 size-4 accent-accent"
            />
            <span>
              <span className="font-medium">{role.label}</span>
              <span className="block text-sm text-ink-muted">
                {role.description}
              </span>
            </span>
          </label>
        ))}
        <p className="text-sm text-ink-muted">
          Choose one or more. Legal Administrator can&apos;t be combined with
          Attorney.
        </p>
        {problem === "no_role" ? (
          <p id="roles-error" className="text-sm font-medium text-danger">
            Choose at least one role.
          </p>
        ) : null}
        {problem === "administrator_attorney" ? (
          <p id="roles-error" className="text-sm font-medium text-danger">
            Legal Administrator can&apos;t be combined with Attorney. Choose one
            of them.
          </p>
        ) : null}
      </fieldset>
      <div>
        <SubmitButton pendingLabel="Sending…">Send invitation</SubmitButton>
      </div>
    </form>
  );
}
