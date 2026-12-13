"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export interface SubmitButtonProps {
  readonly children: ReactNode;
  readonly pendingLabel: string;
  readonly variant?: "primary" | "secondary" | "danger";
  readonly name?: string;
  readonly value?: string;
}

const VARIANTS = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover border-transparent",
  secondary: "bg-surface text-ink hover:bg-paper border-line-strong",
  danger: "bg-surface text-danger hover:bg-danger-bg border-danger",
} as const;

/** Disabled while its form is submitting, so a sign-in is never sent twice. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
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
      className={`inline-flex h-11 items-center justify-center rounded-md border px-5 text-base font-semibold disabled:cursor-wait disabled:opacity-70 ${VARIANTS[variant]}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
