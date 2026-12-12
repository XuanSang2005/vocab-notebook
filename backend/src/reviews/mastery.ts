import { State } from 'ts-fsrs'
import type { ReviewCard } from './review-card.entity'

/**
 * How well a word is known, in four steps, from a word's review card. The word list shows it
 * as dots beside each word and lets the learner filter by it (GET /api/reviews/mastery).
 *
 * The frontend's MASTERY_LEVELS (frontend/src/types/mastery.ts) is the same list, in the same
 * order; keep the two in step.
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

/**
 * From this stability (in days) on, a learned word counts as mastered. Anki calls a card
 * "mature" once its interval reaches 21 days; at the 90 % retention the scheduler aims for,
 * the FSRS interval is about the stability, so this is the same line. Stability is used
 * rather than the interval because the interval is fuzzed and the stability is not.
 */
export const MASTERED_STABILITY_DAYS = 21

/** The mastery level of a word whose card is `card`, or null when it was never reviewed. */
export function masteryLevel(card: Pick<ReviewCard, 'state' | 'stability'> | null): MasteryLevel {
  if (card === null || card.state === State.New) return 'new'
  if (card.state === State.Learning || card.state === State.Relearning) return 'learning'
  return card.stability >= MASTERED_STABILITY_DAYS ? 'mastered' : 'familiar'
}

/** The `topic` value that asks for the words without a topic, as in the app's addresses. */
export const UNSORTED = 'unsorted'
