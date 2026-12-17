import { afterEach, describe, expect, it } from 'vitest'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { clearKeptReviews, keepReview } from './resume.ts'
import {
  openingReview,
  practiceReview,
  reviewIntro,
  reviewToResume,
  wordsStillThere,
  type ReviewState,
} from './reviewState.ts'
import { startSession } from './session.ts'

function word(id: string): Word {
  return {
    id,
    term: id,
    meaning: `meaning of ${id}`,
    example: null,
    tags: [],
    topicId: null,
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

const A = word('a')
const B = word('b')
const C = word('c')
const KINDS = ['type-term'] as const

const due = (about: Word, state: DueItem['review']['state'] = 'review'): DueItem => ({
  word: about,
  review: { due: null, state, reps: 0, lapses: 0 },
})

/** A review of `deck`, with nothing answered yet. */
function review(deck: Word[], extra: Partial<ReviewState> = {}): ReviewState {
  return {
    scopeKey: '',
    mode: 'due',
    deck,
    round: deck,
    counts: { due: deck.length, fresh: 0 },
    available: deck.length,
    session: startSession(deck.map((one) => ({ kind: 'type-term' as const, word: one }))),
    moves: 0,
    answers: [],
    results: {},
    ...extra,
  }
}

afterEach(() => clearKeptReviews())

describe('reviewIntro', () => {
  it('counts the words due and the new ones, after the topic', () => {
    const counts = { due: 12, fresh: 3 }
    expect(reviewIntro(review([A], { counts }), 'Trips', 'in Trips')).toBe(
      'Trips: 12 words due now · 3 new',
    )
    expect(reviewIntro(review([A], { counts: { due: 1, fresh: 0 } }), null, '')).toBe(
      '1 word due now',
    )
    expect(reviewIntro(review([A], { counts: { due: 0, fresh: 1 } }), null, '')).toBe('1 new word')
  })

  it('says how many words a practice round picked, of how many', () => {
    const practice = review([A, B], { mode: 'practice', available: 30 })
    expect(reviewIntro(practice, null, 'in your notebook')).toBe(
      'Practice: 2 of 30 words in your notebook',
    )
    expect(reviewIntro({ ...practice, available: 2 }, null, 'in Trips')).toBe(
      'Practice: 2 words in Trips',
    )
  })

  it('says how far back the missed words go', () => {
    const missed = review([A, B], { mode: 'missed', missedDays: 7, available: 25 })
    expect(reviewIntro(missed, 'Trips', '')).toBe('Trips: Missed in the last 7 days: 2 of 25')
    expect(reviewIntro({ ...missed, available: 2 }, null, '')).toBe(
      'Missed in the last 7 days: 2 words',
    )
  })
})

describe('wordsStillThere', () => {
  it('is false once a word of the review is gone from the notebook', () => {
    const kept = review([A, B])
    expect(wordsStillThere(kept, [A, B, C])).toBe(true)
    expect(wordsStillThere(kept, [A, C])).toBe(false)
  })
})

describe('reviewToResume', () => {
  it('takes up the review in the history entry, finished or not', () => {
    const finished = review([A], { scopeKey: 'k', session: startSession([]) })
    expect(reviewToResume({ review: finished }, 'k')).toBe(finished)
    expect(reviewToResume({ review: finished }, 'other')).toBeNull()
  })

  it('takes up the review kept for the tab only while it is unfinished', () => {
    keepReview('k', review([A], { scopeKey: 'k' }))
    expect(reviewToResume(null, 'k')?.deck).toEqual([A])

    keepReview('k', review([A], { scopeKey: 'k', session: startSession([]) }))
    expect(reviewToResume(null, 'k')).toBeNull()
  })

  it('starts afresh from a review kept before answers were saved', () => {
    const old = { ...review([A], { scopeKey: 'k' }), answers: undefined }
    expect(reviewToResume({ review: old }, 'k')).toBeNull()
  })
})

describe('openingReview', () => {
  const start = {
    scopeKey: 'k',
    missedDays: null,
    due: [due(A), due(B, 'new')],
    missedTotal: 0,
    pool: [A, B, C],
    kinds: KINDS,
  }

  it('starts a review of the words due', () => {
    const opened = openingReview(null, start)
    expect(opened?.mode).toBe('due')
    expect(opened?.deck).toEqual([A, B])
    expect(opened?.counts).toEqual({ due: 1, fresh: 1 })
    expect(opened?.session.total).toBe(2)
  })

  it('is null with nothing due and nothing to take up', () => {
    expect(openingReview(null, { ...start, due: [] })).toBeNull()
  })

  it('starts a review of the missed words, out of how many were missed', () => {
    const opened = openingReview(null, { ...start, missedDays: 7, missedTotal: 40 })
    expect(opened).toMatchObject({ mode: 'missed', missedDays: 7, available: 40 })
  })

  it('takes up a kept review unless one of its words was deleted', () => {
    const kept = review([C], { scopeKey: 'k' })
    expect(openingReview({ review: kept }, start)?.deck).toEqual([C])
    expect(openingReview({ review: kept }, { ...start, pool: [A, B] })?.deck).toEqual([A, B])
  })
})

describe('practiceReview', () => {
  it('asks words already met, out of every candidate', () => {
    const practice = practiceReview('k', [A, B, C], [A, B, C], KINDS)
    expect(practice.mode).toBe('practice')
    expect(practice.available).toBe(3)
    expect(practice.counts).toEqual({ due: 0, fresh: 0 })
    expect(Object.values(practice.levels ?? {}).every((level) => level === 'review')).toBe(true)
  })
})
