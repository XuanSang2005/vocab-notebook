/**
 * The review in progress, kept for this tab, so leaving the review page part-way (a click on
 * the top bar, say) and coming back carries on where it was, however the learner comes back.
 * Back and reload already find it in the history entry; this covers opening the page afresh.
 *
 * One review per scope (every word, a topic, the missed words…), in sessionStorage: it lives
 * as long as the tab, and is left alone after `MAX_AGE`, when the words due have surely
 * changed. The review page decides what a kept review must look like; here it is plain data.
 */

const STORAGE_KEY = 'inkling:review-in-progress'

/** After this long a kept review is not taken up again: a new one starts. */
export const MAX_AGE_MS = 12 * 60 * 60 * 1000

type Kept = Record<string, { savedAt: number; review: unknown }>

function read(): Kept {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '{}') as unknown
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? (kept as Kept) : {}
  } catch {
    return {}
  }
}

function write(kept: Kept) {
  try {
    if (Object.keys(kept).length === 0) window.sessionStorage.removeItem(STORAGE_KEY)
    else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
  } catch {
    // Storage can be blocked or full: the review is then kept only in the history entry.
  }
}

/** Keeps `review` as the review in progress of `scopeKey`. */
export function keepReview(scopeKey: string, review: unknown, now: number = Date.now()): void {
  write({ ...read(), [scopeKey]: { savedAt: now, review } })
}

/** The review in progress of `scopeKey`, when one was kept less than `MAX_AGE_MS` ago. */
export function keptReview(scopeKey: string, now: number = Date.now()): unknown {
  const entry = read()[scopeKey]
  if (!entry || typeof entry.savedAt !== 'number' || now - entry.savedAt > MAX_AGE_MS) return null
  return entry.review ?? null
}

/** Forgets the review in progress of `scopeKey`: it is over. */
export function dropKeptReview(scopeKey: string): void {
  const kept = read()
  if (!(scopeKey in kept)) return
  delete kept[scopeKey]
  write(kept)
}

/** Forgets every review in progress: after signing out, and between tests. */
export function clearKeptReviews(): void {
  write({})
}
