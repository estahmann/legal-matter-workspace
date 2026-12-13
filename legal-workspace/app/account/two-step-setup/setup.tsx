"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { RecoveryCodeList } from "@/components/recovery-codes";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  beginSetupAction,
  finishSetupAction,
  type BeginState,
  type FinishState,
} from "./actions";

type Started = Extract<BeginState, { kind: "started" }>;

const BEGIN_IDLE: BeginState = { kind: "idle" };
const FINISH_IDLE: FinishState = { kind: "idle" };

const STEPS = [
  "Confirm your password",
  "Scan and confirm",
  "Save recovery codes",
] as const;

function Steps({ current }: { readonly current: 0 | 1 | 2 }) {
  return (
    <ol aria-label="Setup steps" className="flex flex-wrap gap-2">
      {STEPS.map((label, index) => {
        const state =
          index < current ? "done" : index === current ? "current" : "todo";
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className={`flex flex-[1_1_180px] items-center gap-2.5 rounded-lg px-3.5 py-3 text-sm ${
              state === "current"
                ? "border-2 border-accent bg-surface font-semibold"
                : "border border-line bg-paper"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                state === "todo"
                  ? "bg-line text-ink"
                  : "bg-accent text-on-accent"
              }`}
            >
              {state === "done" ? "✓" : index + 1}
            </span>
            <span>
              {label}
              {state === "done" ? (
                <span className="sr-only"> (done)</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const card =
  "flex flex-col gap-5 rounded-xl border border-line bg-surface p-6 sm:p-7";

function PasswordStep({
  state,
  action,
}: {
  readonly state: BeginState;
  readonly action: (form: FormData) => void;
}) {
  return (
    <section className={card} aria-labelledby="password-heading">
      <h2
        id="password-heading"
        className="text-[22px] leading-[30px] font-medium"
      >
        Confirm your password
      </h2>
      <p className="leading-relaxed text-ink-muted">
        We ask again because this changes how you sign in.
      </p>
      <form action={action} className="flex max-w-sm flex-col gap-5" noValidate>
        <Field
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="current-password"
          error={
            state.kind === "wrong_password"
              ? "That password isn't right."
              : null
          }
          required
        />
        <div>
          <SubmitButton pendingLabel="Checking…">Continue</SubmitButton>
        </div>
      </form>
    </section>
  );
}

function ScanStep({
  started,
  state,
  action,
}: {
  readonly started: Started;
  readonly state: FinishState;
  readonly action: (form: FormData) => void;
}) {
  return (
    <section className={card} aria-labelledby="scan-heading">
      <h2 id="scan-heading" className="text-[22px] leading-[30px] font-medium">
        Add Legal Workspaces to your authenticator app
      </h2>
      <div className="flex flex-wrap items-start gap-7">
        {/* Scanners need dark modules on light, so the QR keeps fixed colours in both themes. */}
        <svg
          role="img"
          aria-label="QR code for your authenticator app"
          viewBox={`-2 -2 ${started.qrSize + 4} ${started.qrSize + 4}`}
          className="size-48 shrink-0 rounded-lg border border-line bg-white"
          shapeRendering="crispEdges"
        >
          <path d={started.qrPath} fill="#000000" />
        </svg>
        <ol className="flex flex-[1_1_300px] list-decimal flex-col gap-2.5 pl-5 leading-relaxed">
          <li>
            Open an authenticator app on your phone, such as Microsoft
            Authenticator, Google Authenticator or 1Password.
          </li>
          <li>Choose to add an account, then scan this QR code.</li>
          <li>
            Can&apos;t scan? Enter this key instead:
            <span className="mt-2 block rounded-md bg-paper px-3 py-2.5 font-mono tracking-wider">
              {started.manualKey}
            </span>
            <a
              href={started.totpUri}
              className="mt-2 inline-block text-sm text-accent underline"
            >
              On your phone already? Open in your authenticator app
            </a>
          </li>
        </ol>
      </div>
      <form action={action} className="flex max-w-xs flex-col gap-5" noValidate>
        {state.kind === "invalid_code" ? (
          <Alert tone="error" title="That code didn't work.">
            Codes change every 30 seconds. Enter the one showing now.
          </Alert>
        ) : null}
        <Field
          id="code"
          name="code"
          label="Enter the six-digit code your app shows"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={64}
          required
          mono
        />
        <div>
          <SubmitButton pendingLabel="Checking…">Confirm code</SubmitButton>
        </div>
      </form>
    </section>
  );
}

function CodesStep({ codes }: { readonly codes: readonly string[] }) {
  const [saved, setSaved] = useState(false);
  return (
    <section className={card} aria-labelledby="codes-heading">
      <Alert tone="success" title="Two-step verification is on.">
        You&apos;ve been signed out everywhere else.
      </Alert>
      <h2 id="codes-heading" className="text-[22px] leading-[30px] font-medium">
        Save your recovery codes
      </h2>
      <p className="leading-relaxed text-ink-muted">
        If you lose your phone, each code lets you sign in once. Keep them
        somewhere safe and private, such as a password manager. You won&apos;t
        see them again.
      </p>
      <RecoveryCodeList codes={codes} />
      <label className="no-print flex cursor-pointer items-start gap-3 leading-relaxed">
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
          className="mt-0.5 size-5 accent-accent"
        />
        I&apos;ve saved these recovery codes somewhere safe.
      </label>
      {saved ? (
        <Link
          href="/workspace"
          className="no-print inline-flex h-11 items-center self-start rounded-full bg-accent px-5 font-semibold text-on-accent hover:bg-accent-hover"
        >
          Continue to Legal Workspaces
        </Link>
      ) : (
        <p className="no-print text-sm text-ink-muted">
          Tick the box when your codes are saved to continue.
        </p>
      )}
    </section>
  );
}

/** Steps 2 and 3 for one started setup; a new start remounts it. */
function ConfirmAndSave({
  started,
  beginAction,
}: {
  readonly started: Started;
  readonly beginAction: (form: FormData) => void;
}) {
  const [finish, finishAction] = useActionState(finishSetupAction, FINISH_IDLE);
  if (finish.kind === "enabled") {
    return (
      <>
        <div className="no-print">
          <Steps current={2} />
        </div>
        <CodesStep codes={started.recoveryCodes} />
      </>
    );
  }
  if (finish.kind === "start_again") {
    return (
      <>
        <Steps current={0} />
        <Alert tone="error" title="Setup took too long.">
          For your security, confirm your password to start again.
        </Alert>
        <PasswordStep state={BEGIN_IDLE} action={beginAction} />
      </>
    );
  }
  return (
    <>
      <Steps current={1} />
      <ScanStep started={started} state={finish} action={finishAction} />
    </>
  );
}

export function TwoStepSetup() {
  const [begin, beginAction] = useActionState(beginSetupAction, BEGIN_IDLE);
  return (
    <div className="flex flex-col gap-7">
      {begin.kind === "started" ? (
        <ConfirmAndSave
          key={begin.attempt}
          started={begin}
          beginAction={beginAction}
        />
      ) : (
        <>
          <Steps current={0} />
          <PasswordStep state={begin} action={beginAction} />
        </>
      )}
    </div>
  );
}
