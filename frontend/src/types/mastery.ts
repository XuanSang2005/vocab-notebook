/**
 * How well a word is known, in four steps, from least to best known. The server works out
 * each word's level from its review card; the backend's MASTERY_LEVELS
 * (backend/src/reviews/mastery.ts) is the same list, in the same order, with the rule:
 *
 * - `new`: never reviewed.
 * - `learning`: on the short learning steps, after a first review or after being forgotten.
 * - `familiar`: learned, but its memory lasts under 21 days so far (FSRS stability).
 * - `mastered`: learned, and its memory lasts 21 days or more.
 */
export const MASTERY_LEVELS = ['new', 'learning', 'familiar', 'mastered'] as const
export type MasteryLevel = (typeof MASTERY_LEVELS)[number]

/** How each level is named on screen. */
export const MASTERY_LABELS: Record<MasteryLevel, string> = {
  new: 'New',
  learning: 'Learning',
  familiar: 'Familiar',
  mastered: 'Mastered',
}

/** How well one word is known, as GET /api/reviews/mastery sends it. */
export interface WordMastery {
  level: MasteryLevel
  /** ISO 8601: when the word is due. Null for a word never reviewed. */
  due: string | null
  /** How many times it was forgotten after it had been learned. */
  lapses: number
}

/** GET /api/reviews/mastery: each word's mastery, keyed by the word's id. */
export type MasteryMap = Record<string, WordMastery>
