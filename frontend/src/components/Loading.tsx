import { Logo } from './Logo.tsx'

/*
 * What is shown while a page's code downloads. Usually that takes a moment (the service worker
 * has it saved), so both stay invisible for the first part of a second and only then fade in:
 * a quick load shows plain paper rather than a flash of "loading". Screen readers hear the
 * status line at once.
 */

/** Fades its contents in after a short wait (the paper underneath shows meanwhile). */
const LATE_FADE_IN = 'animate-fade-up [animation-delay:400ms]'

/** In the notebook's column, under the top bar, while a notebook page downloads. */
export function PageLoading() {
  return (
    <div role="status" className="grid min-h-[50svh] place-items-center">
      <p className={`-rotate-2 font-hand text-2xl text-ink-soft ${LATE_FADE_IN}`}>
        <span className="animate-pulse">turning the page…</span>
      </p>
    </div>
  )
}

/** The whole window, before there is a top bar: the landing page, sign-in, or the first page. */
export function FullPageLoading() {
  return (
    <div
      data-paper
      role="status"
      className="grid min-h-svh place-items-center bg-paper font-sans text-ink"
    >
      <span className={LATE_FADE_IN}>
        <span className="block animate-pulse">
          <Logo markOnly className="text-3xl" />
        </span>
        <span className="sr-only">Opening Inkling…</span>
      </span>
    </div>
  )
}
