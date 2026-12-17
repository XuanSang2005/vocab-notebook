import { json, request } from './http.ts'

/**
 * "Talk with Penny": she asks a few questions, each to be answered with two or three of the
 * due words, and grades each answer word by word (pages/review/TalkReviewPage.tsx).
 */

/** One of Penny's questions. */
export interface TalkQuestion {
  /** The question, in English. It does not write out any of the words. */
  question: string
  /** The words the answer should use (two or three). */
  wordIds: string[]
  /** A short answer that uses each of the words, shown after the learner's. */
  sample: string
}

/** A talk as POST /api/agent/talk sends it. Every word asked about is in exactly one question. */
export interface Talk {
  questions: TalkQuestion[]
}

/** How one word was used: right, right but for a small slip, or wrong or missing. */
export type WordVerdict = 'correct' | 'minor' | 'wrong'

/** Penny's grade of one answer, as POST /api/agent/talk/grade sends it. */
export interface TalkGrade {
  /** One per word of the question, in its order. */
  words: Array<{ wordId: string; verdict: WordVerdict; note: string }>
  /** One or two short sentences, in Vietnamese, on the answer as a whole. */
  feedback: string
  /** The answer put right or made more natural; empty when it needs nothing. */
  better: string
}

/** How long Penny may take to think of the questions (she may be asked twice) before giving up. */
const TALK_TIMEOUT = 60_000

/** How long grading an answer may take before the learner is offered to judge it themselves. */
const GRADE_TIMEOUT = 30_000

/**
 * Asks Penny for questions about 4 to 8 of the learner's words. Rejects with an `ApiError`: 503
 * when Penny is unavailable (no AI key, busy), 502 when she could not write usable questions,
 * 404 when one of the words was deleted, 429 when the learner has used Penny up for the day,
 * 0 when the server cannot be reached or it took too long.
 */
export function writeTalk(wordIds: string[]): Promise<Talk> {
  return request<Talk>('/api/agent/talk', {
    ...json('POST', { wordIds }),
    signal: AbortSignal.timeout(TALK_TIMEOUT),
  })
}

/** Asks Penny to grade an answer to one of her questions. Rejects with an `ApiError`. */
export function gradeTalk(input: {
  question: string
  wordIds: string[]
  answer: string
}): Promise<TalkGrade> {
  return request<TalkGrade>('/api/agent/talk/grade', {
    ...json('POST', input),
    signal: AbortSignal.timeout(GRADE_TIMEOUT),
  })
}
