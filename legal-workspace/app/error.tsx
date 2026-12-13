"use client";

import Link from "next/link";

/**
 * Shown for any unexpected server error. It never displays the error itself:
 * details stay in the server log (redacted), not on screen.
 */
export default function ErrorPage({ retry }: { readonly retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-6 py-16">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="leading-relaxed text-ink-muted">
        Nothing you entered was shared. Try again, and if it keeps happening,
        tell your Legal Administrator what you were doing and when.
      </p>
      <div className="flex flex-wrap gap-4">
        <button
          type="button"
          onClick={() => retry()}
          className="h-11 cursor-pointer rounded-md bg-accent px-5 font-semibold text-on-accent hover:bg-accent-hover"
        >
          Try again
        </button>
        <Link
          href="/workspace"
          className="inline-flex h-11 items-center text-accent underline"
        >
          Go to your workspace
        </Link>
      </div>
    </main>
  );
}
