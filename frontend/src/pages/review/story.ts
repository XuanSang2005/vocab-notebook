import { writeStory, type Story } from '../../api/story.ts'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { gradeTyped, type TypedGrade } from './spelling.ts'

/**
 * Review with a short story (see StoryReviewPage): which words go in, and how a gap is marked.
 *
 * The gaps are typed, like Penny's other gap question (`context-blank`), not picked from a
 * word bank: with a bank of four to six words the last gaps answer themselves by elimination,
 * and picking is recognition, which spaced repetition counts as weaker than recall. Each gap
 * shows the first letters of its word, as `context-blank` does, so the learner knows which of
 * their words belongs where.
 */

/** The kind each gap is reported as to POST /api/reviews: typed recall, like `context-blank`. */
export const STORY_KIND = 'story-blank'

/** How many words one story reviews (the server's limits). */
export const STORY_WORDS = { min: 4, max: 6 }

/**
 * The words for a story from the words due, or null when there are too few. Words met before
 * come first, in the order the server ranked them (most overdue first): a story is a good way
 * to meet a word again, but a hard first meeting. New words make up the number.
 *
 * The words keep to one topic when one has at least the minimum due: words noted together
 * belong to one subject, so they make one story. Six words from work, family and cooking
 * forced into 80 words make a passage that jumps from scene to scene. Of the topics with
 * enough words, the one whose words come first is taken. When none has enough, the first words
 * of any topic are mixed, but only the minimum: fewer unrelated words are easier to tie into
 * one scene.
 */
export function pickStoryWords(due: readonly DueItem[]): Word[] | null {
  const met = due.filter((item) => item.review.state !== 'new')
  const fresh = due.filter((item) => item.review.state === 'new')
  const ranked = [...met, ...fresh].map((item) => item.word)

  const byTopic = new Map<string, Word[]>()
  for (const word of ranked) {
    if (word.topicId === null) continue
    byTopic.set(word.topicId, [...(byTopic.get(word.topicId) ?? []), word])
  }
  // A Map keeps the order of first insertion: the topic whose first word ranks highest first.
  for (const words of byTopic.values()) {
    if (words.length >= STORY_WORDS.min) return words.slice(0, STORY_WORDS.max)
  }
  return ranked.length >= STORY_WORDS.min ? ranked.slice(0, STORY_WORDS.min) : null
}

/**
 * How a typed answer to one gap compares with the word as the passage uses it (`answer`, for
 * example "affected"). The word in another form ("affect") counts as right but for a slip,
 * like a spelling mistake: the word is known, the grammar slipped. `pool` is every word of
 * the notebook, so another of them is never taken for a slip (see `gradeTyped`).
 */
export function gradeBlank(
  response: string,
  word: Word,
  answer: string,
  pool: readonly Word[] = [],
): TypedGrade {
  const inPassage = gradeTyped(response, { ...word, term: answer }, pool)
  if (inPassage !== 'wrong') return inPassage
  return gradeTyped(response, word, pool) === 'wrong' ? 'wrong' : 'close'
}

/** One gap of the passage, with its word. */
export interface Blank {
  /** The place of the gap in `story.segments`. */
  segment: number
  word: Word
  /** The word as the passage uses it. */
  answer: string
}

/**
 * The gaps of `story` in order, each with its word from `words`. A gap whose word is not
 * there (it cannot happen with the server's checks) is left out rather than shown broken.
 */
export function blanksOf(story: Story, words: readonly Word[]): Blank[] {
  const byId = new Map(words.map((word) => [word.id, word]))
  return story.segments.flatMap((segment, index) => {
    if (segment.type !== 'blank') return []
    const word = byId.get(segment.wordId)
    return word ? [{ segment: index, word, answer: segment.answer }] : []
  })
}

/** The story asked for each set of words, while on its way or once written (see `storyFor`). */
const stories = new Map<string, Promise<Story>>()

/**
 * The story for `words`: asked for once, and the same answer given to every caller until it
 * is forgotten. Writing a story costs an AI call (two when the first is broken), so a page
 * drawn twice (React's strict mode in development, a remount) must not ask twice. A failed
 * request is forgotten at once, so "Try again" really asks again.
 */
export function storyFor(words: readonly Word[]): Promise<Story> {
  const ids = words.map((word) => word.id)
  const key = ids.join(',')
  const known = stories.get(key)
  if (known) return known
  const asked = writeStory(ids)
  stories.set(key, asked)
  asked.catch(() => stories.delete(key))
  return asked
}

/** Forgets the story for `words`, once it has been answered: the next one is a new story. */
export function forgetStory(words: readonly Word[]): void {
  stories.delete(words.map((word) => word.id).join(','))
}

/** Forgets every story. For tests. */
export function forgetStories(): void {
  stories.clear()
}
