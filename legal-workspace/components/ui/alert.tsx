import type { ReactNode } from "react";

export type AlertTone = "error" | "success" | "notice" | "info";

const TONES: Record<
  AlertTone,
  { box: string; iconColour: string; icon: ReactNode }
> = {
  error: {
    box: "border-danger-line bg-danger-bg text-danger-ink",
    iconColour: "",
    icon: <path d="M10 5.5v5.5M10 14v.5" />,
  },
  success: {
    box: "border-success-line bg-success-bg text-success",
    iconColour: "",
    icon: <path d="M6.5 10.5l2.5 2.5 4.5-5" />,
  },
  notice: {
    box: "border-notice-line bg-notice-bg text-ink",
    iconColour: "text-notice-ink",
    icon: <path d="M10 5.5v5.5M10 14v.5" />,
  },
  info: {
    box: "border-accent bg-surface text-accent",
    iconColour: "",
    icon: <path d="M10 9v5M10 6v.5" />,
  },
};

export interface AlertProps {
  readonly tone: AlertTone;
  readonly title: string;
  readonly children?: ReactNode;
}

/**
 * A message box. Errors interrupt (role="alert"); everything else is
 * announced politely. Tone is never shown by colour alone: each has its own
 * icon and the title states what happened.
 */
export function Alert({ tone, title, children }: AlertProps) {
  const { box, iconColour, icon } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex gap-3 rounded-lg border px-4.5 py-4 text-sm leading-relaxed ${box}`}
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        className={`mt-px shrink-0 ${iconColour}`}
      >
        <circle cx="10" cy="10" r="8" />
        {icon}
      </svg>
      <div>
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-0.5">{children}</div> : null}
      </div>
    </div>
  );
}
