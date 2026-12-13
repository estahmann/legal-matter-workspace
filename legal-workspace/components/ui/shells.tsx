import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/session-actions";

function Logo({ size }: { readonly size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <rect x="5" y="4" width="22" height="24" rx="2" />
      <path d="M10 11h12M10 16h12M10 21h7" />
    </svg>
  );
}

export interface AuthShellProps {
  readonly title: string;
  readonly intro?: ReactNode;
  readonly statement: string;
  readonly statementDetail: string;
  readonly children: ReactNode;
}

/** Signed-out pages: a brand panel beside one focused task. Stacks on phones. */
export function AuthShell({
  title,
  intro,
  statement,
  statementDetail,
  children,
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-wrap bg-paper text-ink">
      <div className="flex flex-[1_1_380px] flex-col justify-between gap-12 bg-brand px-8 py-10 text-on-brand sm:px-12 sm:py-14">
        <p className="flex items-center gap-3 text-xl font-semibold">
          <Logo size={32} />
          Legal Workspaces
        </p>
        <div className="max-w-md">
          <p className="text-2xl leading-snug font-medium sm:text-3xl">
            {statement}
          </p>
          <p className="mt-4 leading-relaxed text-on-brand-muted">
            {statementDetail}
          </p>
        </div>
        <p className="text-sm text-on-brand-muted">
          Development preview · fictional data only
        </p>
      </div>
      <main className="flex min-w-0 flex-[999_1_520px] items-center justify-center px-6 py-14">
        <div className="flex w-full max-w-md flex-col gap-7">
          <div>
            <h1 className="text-3xl leading-tight font-semibold">{title}</h1>
            {intro ? (
              <div className="mt-2 leading-relaxed text-ink-muted">{intro}</div>
            ) : null}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

export interface AppShellProps {
  readonly displayName: string;
  readonly departmentName?: string;
  readonly children: ReactNode;
}

/**
 * Signed-in pages until the full application shell (LW-007): who and where
 * you are, links to your account, and sign out.
 */
export function AppShell({
  displayName,
  departmentName,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-brand px-6 py-3 text-on-brand sm:px-8">
        <Link
          href="/workspace"
          className="flex items-center gap-2.5 text-base font-semibold"
        >
          <Logo size={24} />
          Legal Workspaces
        </Link>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          {departmentName ? (
            <span className="text-on-brand-muted">{departmentName}</span>
          ) : null}
          <Link
            href="/account/security"
            className="underline-offset-4 hover:underline"
          >
            {displayName}
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="cursor-pointer underline-offset-4 hover:underline"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10 sm:px-8">
        {children}
      </main>
    </div>
  );
}
