import { Link } from 'react-router'
import { paths } from '../../../routes.ts'
import { StartButton } from '../StartButton.tsx'
import { Wordmark } from '../../../components/Wordmark.tsx'

export function Nav() {
  return (
    <header className="fixed inset-x-0 top-3 z-50 flex justify-center px-3 sm:top-5">
      <nav
        aria-label="Main"
        className="flex w-full max-w-5xl animate-fade-up items-center justify-between rounded-full bg-white/90 py-2 pr-2 pl-5 shadow-[0_8px_30px_-16px_rgba(50,44,82,0.25)] ring-1 ring-white/80 backdrop-blur-xl"
      >
        <a href="#top" aria-label="Vocab Notebook, back to top">
          <Wordmark className="text-xl" />
        </a>
        <div className="flex items-center gap-1 sm:gap-2">
          <a
            href="#how"
            className="hidden rounded-full px-4 py-2 text-sm text-ink-soft transition-colors hover:text-ink sm:block"
          >
            How it works
          </a>
          <a
            href="#tags"
            className="hidden rounded-full px-4 py-2 text-sm text-ink-soft transition-colors hover:text-ink sm:block"
          >
            Tags
          </a>
          <Link
            to={paths.login}
            className="hidden rounded-full px-4 py-2 text-sm text-ink-soft transition-colors hover:text-ink sm:block"
          >
            Sign in
          </Link>
          <StartButton look="quiet">Open notebook</StartButton>
        </div>
      </nav>
    </header>
  )
}
