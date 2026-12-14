import { describe, expect, it } from 'vitest'
import type { DueItem } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import type { Question } from './quiz.ts'
import {
  answer,
  dayLabel,
  deckCounts,
  dueDeck,
  parseMissedDays,
  parseScope,
  scopeParam,
  pickForPractice,
  startSession,
  wordsInScope,
} from './session.ts'

function word(id: string, topicId: string | null = null): Word {
  return {
    id,
    term: id,
    meaning: `meaning of ${id}`,
    example: null,
    tags: [],
    topicId,
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

const A = word('a', 't1')
const B = word('b')
const C = word('c', 't1')

const ask = (about: Word): Question => ({ kind: 'type-term', word: about })
/** The question a word comes back with: told apart from the first by its kind. */
const askAgain = (question: Question): Question => ({
  kind: 'unscramble',
  word: question.word,
  letters: '',
})

describe('parseScope', () => {
  it('reads every word, the unsorted words or one topic from the address', () => {
    expect(parseScope(null)).toEqual({ kind: 'all' })
    expect(parseScope('')).toEqual({ kind: 'all' })
    expect(parseScope('unsorted')).toEqual({ kind: 'unsorted' })
    expect(parseScope('t1')).toEqual({ kind: 'topic', id: 't1' })
  })
})

describe('wordsInScope', () => {
  it('keeps the words of the scope, in order', () => {
    const words = [A, B, C]
    expect(wordsInScope(words, { kind: 'all' })).toEqual([A, B, C])
    expect(wordsInScope(words, { kind: 'topic', id: 't1' })).toEqual([A, C])
    expect(wordsInScope(words, { kind: 'unsorted' })).toEqual([B])
    expect(wordsInScope(words, { kind: 'topic', id: 'gone' })).toEqual([])
  })
})

describe('answer', () => {
  it('takes a word answered correctly out of the review', () => {
    const session = answer(startSession([ask(A), ask(B), ask(C)]), true, askAgain)
    expect(session.queue).toEqual([ask(B), ask(C)])
    expect(session.total).toBe(3)
    expect(session.missed).toEqual([])
  })

  it('sends a word answered wrongly to the back with a new question, and notes it once', () => {
    let session = answer(startSession([ask(A), ask(B)]), false, askAgain)
    expect(session.queue).toEqual([ask(B), askAgain(ask(A))])
    expect(session.missed).toEqual([A])

    session = answer(session, true, askAgain) // B
    session = answer(session, false, askAgain) // A again
    expect(session.queue).toEqual([askAgain(ask(A))])
    expect(session.missed).toEqual([A])

    session = answer(session, true, askAgain)
    expect(session.queue).toEqual([])
    expect(session.missed).toEqual([A])
  })

  it('leaves a finished review as it is', () => {
    const finished = startSession([])
    expect(answer(finished, true, askAgain)).toBe(finished)
  })
})

const due = (about: Word, state: DueItem['review']['state'] = 'review'): DueItem => ({
  word: about,
  review: {
    due: state === 'new' ? null : '2026-01-02T10:00:00.000Z',
    state,
    reps: state === 'new' ? 0 : 1,
    lapses: 0,
  },
})

describe('dueDeck', () => {
  it('keeps the order the server gives, up to the size', () => {
    const items = [due(A), due(B), due(C, 'new')]
    expect(dueDeck(items, { kind: 'all' }, 2)).toEqual([due(A), due(B)])
    expect(dueDeck(items, { kind: 'topic', id: 't1' })).toEqual(items)
  })

  it('keeps only the words without a topic for "unsorted"', () => {
    expect(dueDeck([due(A), due(B), due(C)], { kind: 'unsorted' })).toEqual([due(B)])
  })
})

describe('deckCounts', () => {
  it('counts the words due again and the new ones', () => {
    expect(deckCounts([due(A), due(B, 'new'), due(C, 'relearning')])).toEqual({ due: 2, fresh: 1 })
    expect(deckCounts([])).toEqual({ due: 0, fresh: 0 })
  })
})

describe('pickForPractice', () => {
  it('picks up to the size, in an order set by the random numbers', () => {
    const D = word('d')
    expect(pickForPractice([A, B, C, D], 3, () => 0.999)).toEqual([A, B, C])
    expect(pickForPractice([A, B, C, D], 3, () => 0)).toEqual([B, C, D])
  })

  it('does not change the list it is given', () => {
    const words = [A, B]
    pickForPractice(words, 20, () => 0)
    expect(words).toEqual([A, B])
  })
})

describe('parseMissedDays', () => {
  it.each([
    ['7', 7],
    ['30', 30],
    ['1', 1],
    ['90', 90],
  ])('reads %s as %i days', (value, days) => {
    expect(parseMissedDays(value)).toBe(days)
  })

  it.each([null, '', '0', '91', '2.5', '-3', 'week', '7d'])(
    'reads %s as no missed review',
    (value) => {
      expect(parseMissedDays(value)).toBeNull()
    },
  )
})

describe('scopeParam', () => {
  it('gives the topic value of the address back', () => {
    expect(scopeParam({ kind: 'all' })).toBeNull()
    expect(scopeParam({ kind: 'unsorted' })).toBe('unsorted')
    expect(scopeParam({ kind: 'topic', id: 't1' })).toBe('t1')
  })
})

describe('dayLabel', () => {
  it('says "day" for one, and counts the others', () => {
    expect(dayLabel(1)).toBe('day')
    expect(dayLabel(7)).toBe('7 days')
  })
})
