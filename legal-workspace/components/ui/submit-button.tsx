"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Icon, type IconName } from "./icon";

export type ButtonVariant = "primary" | "secondary" | "danger" | "quiet";

export interface SubmitButtonProps {
  readonly children: ReactNode;
  readonly pendingLabel: string;
  readonly variant?: ButtonVariant;
  readonly icon?: IconName;
  readonly name?: string;
  readonly value?: string;
}

const BASE =
  "inline-flex items-center justify-center gap-2 font-semibold disabled:cursor-wait";

/* Pending never fades: a faded fill reads as disabled and fails contrast.
   Primary turns to a soft navy tint; the others keep their colours. */
export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: `${BASE} h-11 rounded-full border px-6 text-base border-transparent bg-accent text-on-accent hover:bg-accent-hover disabled:border-accent-soft-line disabled:bg-accent-soft disabled:text-accent-soft-ink`,
  secondary: `${BASE} h-11 rounded-full border px-6 text-base border-line-strong bg-surface text-ink hover:bg-paper`,
  danger: `${BASE} h-11 rounded-full border px-6 text-base border-danger-fill-edge bg-danger-fill text-on-danger hover:bg-danger-fill-hover`,
  quiet: `${BASE} min-h-6 text-sm text-ink underline underline-offset-3 hover:text-ink-muted`,
};

/** Disabled while its form is submitting, so nothing is ever sent twice. A
 * spinner and the pending label say that work is under way. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  icon,
  name,
  value,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      aria-disabled={pending}
      className={BUTTON_VARIANTS[variant]}
    >
      {pending ? (
        <>
          <span
            aria-hidden="true"
            className="lw-spin size-4 rounded-full border-2 border-current border-r-transparent"
          />
          {pendingLabel}
        </>
      ) : (
        <>
          {icon ? <Icon name={icon} /> : null}
          {children}
        </>
      )}
    </button>
  );
}
