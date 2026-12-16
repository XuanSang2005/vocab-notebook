import { writeTalk, type Talk, type WordVerdict } from '../../api/talk.ts'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'

/**
 * "Talk with Penny" (see TalkReviewPage): which words go in, and how an answer is counted.
 *
 * Each word of a question is saved as its own answer, so spaced repetition schedules every
 * word: a phrase used well comes back later, one left out or misused sooner, whatever the
 * other words of the same answer did.
 */

/**
 * The kind each word's result is reported as to POST /api/reviews. Its own kind rather than
 * `answer-question` (one word, one question, in the usual review): here one answer carries two
 * or three words, and a word can be judged wrong only because the learner left it out. The
 * server rates both the same way (a written answer: Good when right, Hard with a slip).
 */
export const TALK_KIND = 'talk-answer'

/** How many words one talk reviews (the server's limits). */
export const TALK_WORDS = { min: 4, max: 8 }

/**
 * The words for a talk from the words due, or null when there are too few. Words met before
 * come first, in the order the server ranked them (most overdue first): answering with a
 * phrase needs it to be known a little. New words make up the number.
 *
 * The words keep to one topic when one has at least the minimum due, so the questions make
 * one conversation (about work, about food…) instead of jumping between subjects. Of the
 * topics with enough words, the one whose words come first is taken, up to the maximum. When
 * none has enough, the first words of any topic are mixed, only the minimum: few unrelated
 * words are easier to fit into natural questions.
 */
export function pickTalkWords(due: readonly DueItem[]): Word[] | null {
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
    if (words.length >= TALK_WORDS.min) return words.slice(0, TALK_WORDS.max)
  }
  return ranked.length >= TALK_WORDS.min ? ranked.slice(0, TALK_WORDS.min) : null
}

/**
 * How Penny's verdict on one word is saved: right or wrong, and whether a right one had a
 * slip (counted like a spelling slip, so the word comes back a little sooner).
 */
export function outcomeOf(verdict: WordVerdict): { correct: boolean; typo: boolean } {
  return { correct: verdict !== 'wrong', typo: verdict === 'minor' }
}

/** The talk asked for each set of words, while on its way or once written (see `talkFor`). */
const talks = new Map<string, Promise<Talk>>()

/**
 * The talk for `words`: asked for once, and the same answer given to every caller until it is
 * forgotten. Thinking of the questions costs an AI call (two when the first set is broken), so
 * a page drawn twice (React's strict mode in development, a remount) must not ask twice. A
 * failed request is forgotten at once, so "Try again" really asks again.
 */
export function talkFor(words: readonly Word[]): Promise<Talk> {
  const ids = words.map((word) => word.id)
  const key = ids.join(',')
  const known = talks.get(key)
  if (known) return known
  const asked = writeTalk(ids)
  talks.set(key, asked)
  asked.catch(() => talks.delete(key))
  return asked
}

/** Forgets the talk for `words`, once it has started: the next one is a new talk. */
export function forgetTalk(words: readonly Word[]): void {
  talks.delete(words.map((word) => word.id).join(','))
}

/** Forgets every talk. For tests. */
export function forgetTalks(): void {
  talks.clear()
}
