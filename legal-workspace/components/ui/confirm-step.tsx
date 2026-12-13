import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export { CancelConfirm } from "./cancel-confirm";

export interface ConfirmStepProps {
  /** The quiet action in the row: "Remove access", "Withdraw". */
  readonly action: string;
  /** The question, naming who or what: "Remove Morgan Ellis's access?" */
  readonly title: string;
  /** The bin marks removing something; pass null for other confirmed actions. */
  readonly icon?: IconName | null;
  /** The form: what will happen, hidden inputs, then a danger SubmitButton
   * beside a CancelConfirm. */
  readonly children: ReactNode;
}

/**
 * Removing things starts quiet and then confirms. The row shows an ink text
 * action with a bin; choosing it opens a confirm panel with the question, what
 * will happen, a claret button and Cancel. Built on <details>, so it works
 * without JavaScript and screen readers announce it as expanded.
 */
export function ConfirmStep({
  action,
  title,
  icon = "bin",
  children,
}: ConfirmStepProps) {
  return (
    <details>
      <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-3 hover:text-ink-muted [&::-webkit-details-marker]:hidden">
        {icon ? <Icon name={icon} size={18} /> : null}
        {action}
      </summary>
      <div className="mt-3 flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
        <p className="font-serif text-xl leading-7 font-medium">{title}</p>
        {children}
      </div>
    </details>
  );
}
