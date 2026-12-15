/**
 * The rule that turns wrong answers into "pairs of words the learner mixes up", with no
 * database: GET /api/reviews/confusions reads the answers and hands them to `rankConfusions`.
 *
 * A mix-up is a wrong answer that picked another of the learner's words (see
 * `ReviewLog.chosenWordId`). "affect" picked for "effect" and "effect" picked for "affect" are
 * the same pair: the learner cannot tell the two apart, whichever was asked.
 */

export const CONFUSION_LIMITS = {
  /**
   * A pair counts once it was mixed up this many times. Once can be a slip of the finger or a
   * guess between options; twice in the window is a pattern worth a comparison card.
   */
  minTimes: 2,
  /** Days back when `days` is left out: long enough for a word to come up a few times. */
  daysDefault: 30,
  daysMax: 90,
  /** The most pairs sent: a short list to work through, not a report. */
  pairsMax: 10,
}

/** A wrong answer about `wordId` that picked `chosenWordId` instead. */
export interface Mixup {
  wordId: string
  chosenWordId: string
  reviewedAt: Date
}

/** Two words the learner mixed up, and how often. */
export interface ConfusedPair {
  /**
   * The two word ids. First the one that was asked (and missed) more often, the word the
   * learner has trouble pinning down; for a tie, the smaller id, so the order is stable.
   */
  wordIds: [string, string]
  /** How many mix-ups, both directions together. */
  times: number
  /** When the latest of them was. */
  lastConfusedAt: Date
}

/**
 * The pairs mixed up at least `minTimes` times (either direction), the most mixed up first
 * and, among those, the most recent first; at most `pairsMax`.
 */
export function rankConfusions(
  mixups: readonly Mixup[],
  { minTimes, pairsMax } = CONFUSION_LIMITS,
): ConfusedPair[] {
  const tally = new Map<
    string,
    { low: string; high: string; asked: Map<string, number>; times: number; last: Date }
  >()

  for (const { wordId, chosenWordId, reviewedAt } of mixups) {
    if (wordId === chosenWordId) continue
    const [low, high] = wordId < chosenWordId ? [wordId, chosenWordId] : [chosenWordId, wordId]
    const key = `${low}|${high}`
    const seen = tally.get(key) ?? { low, high, asked: new Map(), times: 0, last: reviewedAt }
    seen.times++
    seen.asked.set(wordId, (seen.asked.get(wordId) ?? 0) + 1)
    if (reviewedAt > seen.last) seen.last = reviewedAt
    tally.set(key, seen)
  }

  return [...tally.values()]
    .filter((pair) => pair.times >= minTimes)
    .map(({ low, high, asked, times, last }): ConfusedPair => {
      const highFirst = (asked.get(high) ?? 0) > (asked.get(low) ?? 0)
      return { wordIds: highFirst ? [high, low] : [low, high], times, lastConfusedAt: last }
    })
    .sort(
      (a, b) =>
        b.times - a.times ||
        b.lastConfusedAt.getTime() - a.lastConfusedAt.getTime() ||
        a.wordIds.join().localeCompare(b.wordIds.join()),
    )
    .slice(0, pairsMax)
}
