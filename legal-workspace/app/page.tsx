export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16 sm:px-12">
      <header className="mb-16 flex items-center gap-3 text-sm font-semibold tracking-wide">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-xl bg-teal-800 text-white"
        >
          LW
        </span>
        Legal Workspace
      </header>
      <section className="max-w-2xl">
        <p className="mb-5 text-sm font-medium text-teal-800 dark:text-teal-300">
          Local development · Foundation
        </p>
        <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
          More time for legal work.
        </h1>
        <p className="mt-6 text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          A thoughtful, independent workspace for in-house legal teams. Capture
          more information while asking attorneys to do less.
        </p>
        <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <h2 className="font-medium">Your local foundation is ready.</h2>
          <p className="mt-2 leading-7 text-zinc-600 dark:text-zinc-400">
            Matter management, calendar, and reporting will be developed
            incrementally after the product blueprint and ticket dependencies
            are reviewed.
          </p>
          <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
            Development preview. No accounts or matter data are connected.
          </p>
        </div>
      </section>
    </main>
  );
}
