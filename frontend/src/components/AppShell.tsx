import { Link, Outlet } from 'react-router'
import { paths } from '../routes.ts'
import { primaryButton } from './styles.ts'
import { Wordmark } from './Wordmark.tsx'

/**
 * The frame around every notebook page: paper background, a top bar with the way home and the
 * "New word" button, and a centred column where the page (the route's `<Outlet />`) is drawn.
 */
export function AppShell() {
  return (
    <div data-paper className="relative min-h-svh bg-paper font-sans text-ink selection:bg-butter">
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(40%_35%_at_90%_0%,var(--color-lilac),transparent_70%),radial-gradient(35%_30%_at_0%_100%,var(--color-peach),transparent_70%)] opacity-60"
      />

      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between rounded-full bg-white/90 py-2 pr-2 pl-5 shadow-[0_8px_30px_-16px_rgba(50,44,82,0.25)] ring-1 ring-white/80 backdrop-blur-xl">
          <Link
            to={paths.notebook}
            aria-label="Vocab Notebook, your words"
            className="rounded-full"
          >
            <Wordmark className="text-xl" />
          </Link>
          <Link to={paths.newWord} className={`${primaryButton} px-4 py-2 text-sm`}>
            <span aria-hidden className="text-base leading-none">
              +
            </span>
            New word
          </Link>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-5xl px-4 pt-8 pb-24 sm:px-6 sm:pt-12">
        <Outlet />
      </main>
    </div>
  )
}
