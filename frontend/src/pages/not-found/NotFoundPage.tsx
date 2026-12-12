import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { primaryButton, quietButton } from '../../components/styles.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'

/**
 * Cuts a zigzag along the bottom of the sheet so it looks torn out of the notebook.
 * Each pair is a corner of the shape: "how far across, how far down".
 */
const TORN_EDGE =
  '[clip-path:polygon(0_0,100%_0,100%_93%,92%_100%,84%_93%,75%_99%,66%_92%,57%_98%,48%_93%,39%_100%,30%_94%,21%_99%,12%_93%,5%_98%,0_94%)]'

/**
 * Shown for any address the app does not know: a torn, empty notebook page, one line of help,
 * and the two ways back (the notebook and the landing page).
 */
export function NotFoundPage() {
  usePageTitle('Page not found')
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center pt-4 text-center sm:pt-8">
      {/* Decoration only, so screen readers skip it. The shadow sits on this wrapper because
          a clipped element cannot show a shadow of its own. */}
      <div
        aria-hidden
        className="relative w-60 -rotate-2 drop-shadow-[0_24px_28px_rgba(109,92,232,0.22)] sm:w-64"
      >
        {/* The next page of the notebook, showing behind the tear. */}
        <div className="absolute inset-0 translate-x-2 translate-y-2 rotate-3 rounded-[2rem] bg-white/60 ring-1 ring-white" />
        <NotePaper size="page" className={`pt-5 pr-5 pb-16 ${TORN_EDGE}`}>
          <p className="text-right font-hand text-xl text-ink-soft">p. 404</p>
          <p className="mt-10 -rotate-3 font-hand text-3xl leading-tight text-grape">
            nothing written here
          </p>
        </NotePaper>
      </div>

      <h1 className="mt-10 font-display text-4xl leading-tight font-[380] tracking-[-0.03em] sm:text-5xl">
        Page not found
      </h1>
      <p className="mt-3 text-lg text-ink-soft">
        Check the address, or go back to your words. They are all still there.
      </p>

      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link to={paths.notebook} className={primaryButton}>
          Go to your words
        </Link>
        <Link to={paths.landing} className={quietButton}>
          Home page
        </Link>
      </div>
    </div>
  )
}
