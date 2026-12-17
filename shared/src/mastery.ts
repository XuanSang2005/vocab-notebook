/**
 * How well a word is known, in four steps, from least to best known. The server works out
 * each word's level from its review card (the backend's reviews/mastery.ts):
 *
 * | Level      | Rule                                                              |
 * | ---------- | ----------------------------------------------------------------- |
 * | `new`      | no card yet (never reviewed), or a card still in the New state    |
 * | `learning` | the card is in the Learning or Relearning state (on its steps)    |
 * | `familiar` | the card is in the Review state, stability under 21 days          |
 * | `mastered` | the card is in the Review state, stability of 21 days or more     |
 */
export const MASTERY_LEVELS = ['new', 'learning', 'familiar', 'mastered'] as const
export type MasteryLevel = (typeof MASTERY_LEVELS)[number]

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
