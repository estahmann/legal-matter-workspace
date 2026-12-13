import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16 sm:px-12">
      <header className="mb-16 flex items-center gap-3 text-sm font-semibold tracking-wide">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-brand text-on-brand"
        >
          LW
        </span>
        Legal Workspaces
      </header>
      <section className="max-w-2xl">
        <p className="mb-5 text-sm font-medium text-accent">
          Local development · Sign-in
        </p>
        <h1 className="text-4xl leading-tight font-semibold tracking-tight sm:text-6xl">
          More time for legal work.
        </h1>
        <p className="mt-6 text-lg leading-8 text-ink-muted">
          A thoughtful, independent workspace for in-house legal teams. Capture
          more information while asking attorneys to do less.
        </p>
        <Link
          href="/sign-in"
          className="mt-10 inline-flex h-12 items-center rounded-md bg-accent px-6 text-base font-semibold text-on-accent hover:bg-accent-hover"
        >
          Sign in
        </Link>
        <div className="mt-10 border-t border-line pt-6">
          <p className="text-sm text-ink-muted">
            Development preview. Sign-in works with fictional accounts only; no
            matter data is connected.
          </p>
        </div>
      </section>
    </main>
  );
}
