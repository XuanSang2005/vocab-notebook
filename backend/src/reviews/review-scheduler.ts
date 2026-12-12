import { Injectable } from '@nestjs/common'
import { DefaultScheduler, State, type ScheduleStatus } from 'ts-fsrs'
import type { ReviewCard } from './review-card.entity'
import type { ReviewRating } from './reviews.rules'

/**
 * How the FSRS scheduler is set up. FSRS-6 is the model Anki uses; its memory state is
 * stability + difficulty, which is what review_cards stores. (FSRS-7, the ts-fsrs v6 default,
 * also needs a `stabilityFast` column: add one in a migration before switching.)
 */
const SCHEDULER_OPTIONS = {
  version: 'FSRS-6',
  /** Aim for a 90 % chance of remembering a word when it comes back. */
  desiredRetention: 0.9,
  /** A new or forgotten word comes back after 1 and 10 minutes before it is spaced out in days. */
  enableShortTerm: true,
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  /** Spread intervals of a few days and more a little, so words learned together do not all come back on the same day. */
  enableFuzz: true,
  maximumInterval: 36_500,
} as const

/** What "now" is. A provider of its own, so the specs can move time forward. */
@Injectable()
export class ReviewClock {
  now(): Date {
    return new Date()
  }
}

/** The columns of a review card, as the scheduler leaves them after an answer. */
export type ReviewCardFields = Pick<
  ReviewCard,
  | 'wordId'
  | 'due'
  | 'stability'
  | 'difficulty'
  | 'scheduledDays'
  | 'learningStep'
  | 'reps'
  | 'lapses'
  | 'state'
  | 'lastReview'
>

/**
 * The FSRS scheduler (ts-fsrs), and the translation between its card shape and a row of
 * review_cards. Pure computation: it reads and writes no database.
 */
@Injectable()
export class ReviewScheduler {
  // ts-fsrs builds its scheduler asynchronously; it is built once and shared.
  private readonly scheduler = DefaultScheduler<'FSRS-6'>(SCHEDULER_OPTIONS)

  /**
   * The card after one answer rated `rating` at `reviewTime`. `card` is the row as it is now,
   * or null for a word that was never reviewed. The row passed in is not changed.
   *
   * `reviewTime` must not be before the card's last review (ts-fsrs refuses a negative
   * elapsed time); ReviewsService makes sure of that.
   */
  async review(
    wordId: string,
    card: ReviewCardFields | null,
    rating: ReviewRating,
    reviewTime: Date,
  ): Promise<ReviewCardFields> {
    const scheduler = await this.scheduler
    const before = card ?? newCard(wordId, reviewTime)
    const { card: after } = scheduler.review({
      card: {
        cardId: wordId,
        dueAt: before.due,
        lastReviewAt: before.lastReview,
        stability: before.stability,
        difficulty: before.difficulty,
        state: before.state,
        scheduleStatus: scheduleStatusOf(before.state),
        reps: before.reps,
        lapses: before.lapses,
        scheduledDays: before.scheduledDays,
        learningStep: before.learningStep,
      },
      grade: rating,
      now: reviewTime,
    })

    return {
      wordId,
      due: after.dueAt,
      stability: after.stability,
      difficulty: after.difficulty,
      scheduledDays: after.scheduledDays,
      learningStep: after.learningStep,
      reps: after.reps,
      lapses: after.lapses,
      state: after.state,
      lastReview: after.lastReviewAt,
    }
  }
}

/** The card of a word that was never reviewed: due at once, no memory state yet. */
function newCard(wordId: string, now: Date): ReviewCardFields {
  return {
    wordId,
    due: now,
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningStep: 0,
    reps: 0,
    lapses: 0,
    state: State.New,
    lastReview: null,
  }
}

/** ts-fsrs v6 wants a schedule status next to the state; it follows from the state. */
function scheduleStatusOf(state: State): ScheduleStatus {
  if (state === State.New) return 'new'
  if (state === State.Review) return 'review'
  return 'learning'
}
