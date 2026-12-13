import type { ComponentProps } from "react";

type InputProps = Omit<
  ComponentProps<"input">,
  "id" | "className" | "aria-describedby" | "aria-invalid"
>;

export interface FieldProps extends InputProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  /** Shown under the field and announced with it; marks the field invalid. */
  readonly error?: string | null;
  readonly mono?: boolean;
}

/**
 * A labelled text input. The label is always visible (no placeholder-only
 * fields), and the hint and error are tied to the input for screen readers.
 */
export function Field({
  id,
  label,
  hint,
  error,
  mono = false,
  ...input
}: FieldProps) {
  const hintId = hint ? `${id}-hint` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [hintId, errorId]
    .filter((value) => value !== null)
    .join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        className={`h-11 rounded-md border bg-surface px-3 text-base text-ink ${
          error ? "border-danger" : "border-line-strong"
        } ${mono ? "font-mono tracking-widest" : ""}`}
        {...input}
      />
      {hint ? (
        <p id={hintId ?? undefined} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId ?? undefined}
          className="text-sm font-medium text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
