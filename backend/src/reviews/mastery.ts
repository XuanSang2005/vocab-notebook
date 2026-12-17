import type { MasteryLevel } from '@inkling/shared'
import { State } from 'ts-fsrs'
import type { ReviewCard } from './review-card.entity'

/**
 * How well a word is known, in four steps, from a word's review card. The word list shows it
 * as dots beside each word and lets the learner filter by it (GET /api/reviews/mastery). The
 * levels and their rules are listed with MASTERY_LEVELS in @inkling/shared
 * (shared/src/mastery.ts), which the frontend reads too.
 */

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
