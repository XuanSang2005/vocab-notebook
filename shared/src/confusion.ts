import type { Word } from './word.ts'

/**
 * Words the learner mixes up, as the server finds them from wrong answers that picked another
 * of their words, and Penny's card telling the two apart.
 */

/** One entry of GET /api/reviews/confusions. */
export interface ConfusablePair {
  /** First the word asked (and missed) more often: the one the learner cannot pin down. */
  words: [Word, Word]
  /** How many times the two were mixed up in the period, either way round. */
  times: number
  /** ISO 8601: the latest of them. */
  lastConfusedAt: string
}

/** One of the card's example sentences. */
export interface ComparisonExample {
  wordId: string
  /** An English sentence using the word. */
  sentence: string
  /** The word exactly as the sentence spells it (for example "affected"). */
  answer: string
}

/** POST /api/agent/compare-words: Penny's comparison card, the words in the order asked. */
export interface WordComparison {
  wordIds: [string, string]
  /** What tells the two apart, in Vietnamese, quoting the English words. */
  explanation: string
  /** One per word, in the order of `wordIds`. */
  examples: [ComparisonExample, ComparisonExample]
}

/** Limits the confusions API uses. */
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

/**
 * The question kind of "which word fits this sentence?" with only the two words of a pair to
 * choose from, as it is sent to POST /api/reviews.
 */
export const PAIR_KIND = 'pick-between'
