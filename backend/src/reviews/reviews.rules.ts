import { type Grade, Rating, State } from 'ts-fsrs'

/**
 * The rules of spaced repetition that need no database: how a quiz answer becomes an FSRS
 * rating, and the limits of the reviews API.
 *
 * The learner never presses Again / Hard / Good / Easy. The quiz (frontend pages/review)
 * marks each answer right or wrong, notes a small spelling slip in a typed answer, and times
 * it; `ratingFor` turns that into the rating.
 */

/** The ratings `ratingFor` can give: Again 1, Hard 2, Good 3, Easy 4 (never Manual, 0). */
export type ReviewRating = Grade

/**
 * Questions where the answer is shown and the learner picks it: easier than recalling it, so
 * a right answer is at most Good. `pick-usage` (which of three sentences uses the word well)
 * is written by the AI helper. `pick-between` (which of two words the learner mixes up fits
 * one of the helper's sentences) is the practice on a confusable pair.
 */
export const RECOGNITION_KINDS = [
  'choose-meaning',
  'choose-term',
  'true-false',
  'pick-usage',
  'pick-between',
] as const

/**
 * Questions where the learner produces the answer (types it, puts it together): a right answer
 * is real recall, and a quick one is Easy. `context-blank` (the word left out of a sentence
 * the learner has never seen) is written by the AI helper, and so is `story-blank` (one gap of
 * a short story; its time is only the time spent in that gap, so the usual 5 s applies).
 */
export const RECALL_KINDS = [
  'type-term',
  'fill-blank',
  'unscramble',
  'listen-type',
  'context-blank',
  'story-blank',
] as const

/**
 * Questions where the learner writes a whole sentence with the word (translates one, makes
 * one up, or answers a question of the AI helper's with it) and the helper grades it. A right
 * answer is Good however fast it came: writing a sentence takes as long as it takes, so speed
 * says nothing about how well the word is known. `talk-answer` is one word of an answer in
 * "Talk with Penny", where one answer uses two or three words and each is graded on its own.
 */
export const PRODUCTION_KINDS = [
  'translate',
  'write-sentence',
  'answer-question',
  'talk-answer',
] as const

/**
 * A right answer to a recognition question that took longer than this (in milliseconds) is
 * Hard instead of Good: the learner got there, but had to think a long time between choices.
 */
export const SLOW_RECOGNITION_MS = 15_000

/**
 * A right answer to a recall question given faster than this (in milliseconds) is Easy instead
 * of Good: the word came at once. Typing the word itself takes a few seconds, so 5 s is quick.
 */
export const FAST_RECALL_MS = 5_000

/**
 * Kinds that need more reading than the others before the learner can answer, and the limits
 * (in milliseconds) used for them in place of SLOW_RECOGNITION_MS and FAST_RECALL_MS.
 */
export const KIND_TIME_LIMITS: Readonly<Record<string, { slow?: number; fast?: number }>> = {
  /** Three whole sentences to read and weigh. */
  'pick-usage': { slow: 40_000 },
  /** A whole new sentence to read before the gap makes sense. */
  'context-blank': { fast: 10_000 },
}

export interface QuizAnswer {
  /** Whether the quiz marked the answer right. */
  correct: boolean
  /**
   * True when a right typed answer had a small spelling slip (one letter off, say), or a right
   * sentence a small mistake. Left out, null or false: the answer was exact.
   */
  typo?: boolean | null
  /** The question kind, for example "choose-meaning". An unknown kind counts as recognition. */
  kind: string
  /** How long the learner took, in milliseconds. Without it the speed changes nothing. */
  ms?: number | null
}

/** True for the kinds where the learner produced the answer (RECALL_KINDS). */
export function isRecallKind(kind: string): boolean {
  return (RECALL_KINDS as readonly string[]).includes(kind)
}

/** True for the kinds where the learner wrote a whole sentence (PRODUCTION_KINDS). */
export function isProductionKind(kind: string): boolean {
  return (PRODUCTION_KINDS as readonly string[]).includes(kind)
}

/**
 * The FSRS rating for one quiz answer:
 *
 * | Answer                          | Rating                                              |
 * | ------------------------------- | --------------------------------------------------- |
 * | wrong (any kind)                | Again                                               |
 * | right, recognition (or other)   | Good; Hard when slower than 15 s (pick-usage: 40 s) |
 * | right, recall (typed)           | Good; Easy when faster than 5 s (context-blank: 10 s) |
 * | right, production (a sentence)  | Good, whatever the speed                            |
 * | right, with a slip              | Hard, whatever the kind or speed                    |
 *
 * For a production question a "slip" is a sentence the helper judged right but for a small
 * mistake of grammar or spelling.
 */
export function ratingFor(answer: QuizAnswer): ReviewRating {
  if (!answer.correct) return Rating.Again
  if (answer.typo) return Rating.Hard
  if (isProductionKind(answer.kind)) return Rating.Good

  const ms = answer.ms ?? null
  // The kind is whatever the client sent: only the table's own entries count.
  const limits = Object.hasOwn(KIND_TIME_LIMITS, answer.kind) ? KIND_TIME_LIMITS[answer.kind]! : {}
  if (isRecallKind(answer.kind)) {
    return ms !== null && ms < (limits.fast ?? FAST_RECALL_MS) ? Rating.Easy : Rating.Good
  }
  return ms !== null && ms > (limits.slow ?? SLOW_RECOGNITION_MS) ? Rating.Hard : Rating.Good
}

/** How the API names a card's FSRS state. The column stores the number (ts-fsrs `State`). */
export type ReviewStateName = 'new' | 'learning' | 'review' | 'relearning'

const STATE_NAMES: Record<State, ReviewStateName> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
}

export function stateName(state: State): ReviewStateName {
  return STATE_NAMES[state]
}

export const REVIEW_LIMITS = {
  /** GET /api/reviews/due: how many words when `limit` is left out, and the most it may ask. */
  dueDefault: 20,
  dueMax: 100,
  /** POST /api/reviews: how many answers one request may carry. */
  answersMin: 1,
  answersMax: 200,
  /** The column review_logs.kind is varchar(30). */
  kindMax: 30,
  /** An answer time above one hour is not a real answer time. */
  msMax: 3_600_000,
  /** GET /api/reviews/missed: how many days back when `days` is left out, and the most. */
  missedDaysDefault: 7,
  missedDaysMax: 90,
}

export const REVIEW_MESSAGES = {
  topicNotUuid: 'Topic must be a topic id.',
  topicNotUuidOrUnsorted: 'Topic must be a topic id or "unsorted".',
  limitNotWhole: `Limit must be a whole number from 1 to ${REVIEW_LIMITS.dueMax}.`,
  daysNotWhole: `Days must be a whole number from 1 to ${REVIEW_LIMITS.missedDaysMax}.`,
  answersNotList: 'Answers must be a list.',
  answersEmpty: 'Send at least one answer.',
  answersTooMany: `Send at most ${REVIEW_LIMITS.answersMax} answers at a time.`,
  answerNotObject: 'Each answer must be an object.',
  wordIdNotUuid: 'Each answer needs the id of its word (wordId).',
  kindRequired: 'Each answer needs the kind of question (kind).',
  kindTooLong: `The kind of question must be at most ${REVIEW_LIMITS.kindMax} characters.`,
  correctNotBoolean: 'Each answer must say whether it was right (correct: true or false).',
  typoNotBoolean: 'A spelling slip (typo) must be true or false.',
  msNotWhole: `The answer time (ms) must be a whole number from 0 to ${REVIEW_LIMITS.msMax}.`,
  answeredAtNotDate: 'The answer time (answeredAt) must be an ISO 8601 date and time.',
  chosenWordIdNotUuid: 'The word picked (chosenWordId) must be the id of a word.',
  wordNotFound: 'Word not found.',
}
