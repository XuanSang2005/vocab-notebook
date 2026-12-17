import { json, request } from './http.ts'

/**
 * Review with a short story: Penny writes a passage of about 80 words that uses each of a few
 * due words once, and the learner fills the gaps (pages/review/StoryReviewPage.tsx).
 */

/** One stretch of the passage: plain text, or the gap where one of the words stands. */
export type StorySegment =
  | { type: 'text'; text: string }
  | {
      type: 'blank'
      wordId: string
      /** The word exactly as the passage uses it, for example "affected" for "affect". */
      answer: string
    }

/** A multiple-choice question about what happens in the story. Not graded into reviews. */
export interface ComprehensionQuestion {
  question: string
  /** Three options, in the order to show them. */
  options: string[]
  /** The place of the right option in `options`. */
  answer: number
}

/** A story as POST /api/agent/story sends it. */
export interface Story {
  segments: StorySegment[]
  questions: ComprehensionQuestion[]
}

/** How long writing a story may take (the server may ask the AI twice) before giving up. */
const STORY_TIMEOUT = 60_000

/**
 * Asks Penny for a story with 4 to 6 of the learner's words. Rejects with an `ApiError`: 503
 * when Penny is unavailable (no AI key, busy), 502 when she could not write a usable story,
 * 404 when one of the words was deleted, 429 when the learner has used Penny up for the day,
 * 0 when the server cannot be reached or it took too long.
 */
export function writeStory(wordIds: string[]): Promise<Story> {
  return request<Story>('/api/agent/story', {
    ...json('POST', { wordIds }),
    signal: AbortSignal.timeout(STORY_TIMEOUT),
  })
}
