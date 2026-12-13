import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16 sm:px-12">
      <header className="mb-16 flex items-center gap-3 text-xl font-semibold">
        <Logo size={32} />
        Legal Workspaces
      </header>
      <section className="max-w-2xl">
        <p className="mb-5 text-sm font-medium text-accent">
          Local development · Sign-in
        </p>
        <h1 className="text-4xl leading-tight font-medium sm:text-6xl">
          More time for legal work.
        </h1>
        <p className="mt-6 text-lg leading-8 text-ink-muted">
          Your matters, contracts and deadlines, as you left them. New work
          logged as it arrives, finished work cleared away.
        </p>
        <Link
          href="/sign-in"
          className="mt-10 inline-flex h-12 items-center rounded-full bg-accent px-6 text-base font-semibold text-on-accent hover:bg-accent-hover"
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
