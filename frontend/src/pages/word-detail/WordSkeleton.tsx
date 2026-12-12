import { Sheet } from './Sheet.tsx'

/** Grey bar standing in for a line of text that has not loaded yet. */
const bar = 'animate-pulse rounded-full bg-ink/10'

/**
 * Shown while the word loads: the same sheet with grey bars where the date, term, meaning,
 * example and tags will be, so the page does not jump when the word arrives.
 */
export function WordSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading word…</span>
      <div aria-hidden>
        <Sheet>
          <div className={`${bar} ml-auto h-5 w-32`} />
          <div className={`${bar} mt-4 h-12 w-2/3 md:h-16`} />
          <div className={`${bar} mt-7 h-5 w-full`} />
          <div className={`${bar} mt-3 h-5 w-4/5`} />
          <div className={`${bar} mt-7 h-6 w-3/5`} />
          <div className="mt-7 flex gap-2">
            <div className={`${bar} h-11 w-24`} />
            <div className={`${bar} h-11 w-28`} />
          </div>
        </Sheet>
        <div className="mt-6 flex justify-between gap-3">
          <div className={`${bar} h-11 w-24`} />
          <div className={`${bar} h-11 w-28`} />
        </div>
      </div>
    </div>
  )
}
