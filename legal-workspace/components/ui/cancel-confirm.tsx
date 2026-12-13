"use client";

import type { MouseEvent } from "react";

/** Closes the confirm step it sits in and returns focus to the action that
 * opened it. Without JavaScript, choosing the action again also closes it. */
export function CancelConfirm({
  label = "Cancel",
}: {
  readonly label?: string;
}) {
  function cancel(event: MouseEvent<HTMLButtonElement>) {
    const details = event.currentTarget.closest("details");
    if (!details) return;
    details.open = false;
    details.querySelector("summary")?.focus();
  }
  return (
    <button
      type="button"
      onClick={cancel}
      className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-surface px-6 text-base font-semibold text-ink hover:bg-paper"
    >
      {label}
    </button>
  );
}
