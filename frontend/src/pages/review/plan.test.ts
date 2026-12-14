import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import { levelOf, pendingItems, planQuiz, settlePending, type Level } from './plan.ts'
import { KINDS, type Question, type Random } from './quiz.ts'

function word(id: string, example: string | null = null): Word {
  return {
    id,
    term: `term ${id}`,
    meaning: `meaning ${id}`,
    example: example ?? null,
    tags: [],
    topicId: null,
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

const A = word('a', 'A sentence with term a in it.')
const B = word('b')
const C = word('c')
const D = word('d')
const E = word('e')
const POOL = [A, B, C, D, E]

/** A "random" number that leaves a shuffle as it was. */
const last: Random = () => 0.999

const kindsOf = (questions: Question[]) =>
  questions.map((question) =>
    question.kind === 'pending'
      ? `${question.word.id}:pending ${question.want}`
      : `${question.word.id}:${question.kind}`,
  )

describe('levelOf', () => {
  it.each([
    ['new', 'new'],
    ['learning', 'learning'],
    ['relearning', 'learning'],
    ['review', 'review'],
  ] as const)('%s is %s', (state, level) => {
    expect(levelOf(state)).toBe(level)
  })
})

describe('planQuiz', () => {
  const levels: Record<string, Level> = {
    a: 'new',
    b: 'learning',
    c: 'learning',
    d: 'review',
    e: 'review',
  }

  it('asks new words the app’s way, and the others Penny’s way, the ready ones first', () => {
    const quiz = planQuiz([A, B, C, D, E], levels, POOL, { kinds: KINDS, ai: true, random: last })

    expect(kindsOf(quiz)).toEqual([
      'a:choose-meaning',
      'e:write-sentence',
      'b:pending context-blank',
      'c:pending pick-usage',
      'd:pending translate',
    ])
  })

  it('asks every word the app’s way when Penny is not connected', () => {
    const quiz = planQuiz([A, B, D], levels, POOL, { kinds: KINDS, ai: false, random: last })

    expect(quiz.every((question) => (KINDS as readonly string[]).includes(question.kind))).toBe(
      true,
    )
  })

  it('counts a word without a level as new', () => {
    const quiz = planQuiz([B], {}, POOL, { kinds: KINDS, ai: true, random: last })

    expect(quiz[0]!.kind).not.toBe('pending')
  })
})

describe('pendingItems', () => {
  it('lists each pending question once', () => {
    const queue: Question[] = [
      { kind: 'type-term', word: A },
      { kind: 'pending', word: B, want: 'translate' },
      { kind: 'pending', word: B, want: 'translate' },
      { kind: 'pending', word: C, want: 'pick-usage' },
    ]

    expect(pendingItems(queue)).toEqual([
      { wordId: 'b', kind: 'translate' },
      { wordId: 'c', kind: 'pick-usage' },
    ])
  })
})

describe('settlePending', () => {
  const queue: Question[] = [
    { kind: 'type-term', word: E },
    { kind: 'pending', word: A, want: 'context-blank' },
    { kind: 'pending', word: B, want: 'translate' },
    { kind: 'pending', word: C, want: 'pick-usage' },
  ]
  const asked = [
    { wordId: 'a', kind: 'context-blank' as const },
    { wordId: 'b', kind: 'translate' as const },
  ]

  it('puts in the questions Penny wrote, and the app’s own for those she did not', () => {
    const settled = settlePending(
      queue,
      asked,
      [{ wordId: 'b', kind: 'translate', vietnamese: 'Xin chào.', reference: 'Hello.' }],
      POOL,
      last,
    )

    expect(settled[0]).toBe(queue[0])
    // Penny did not write A's question: the app asks it as a blank in A's own example.
    expect(settled[1]).toMatchObject({ kind: 'fill-blank', word: A })
    expect(settled[2]).toEqual({
      kind: 'translate',
      word: B,
      vietnamese: 'Xin chào.',
      reference: 'Hello.',
    })
    // C was not asked about: still pending.
    expect(settled[3]).toBe(queue[3])
  })

  it('asks every word asked about the app’s way when the request failed', () => {
    const settled = settlePending(queue, asked, null, POOL, last)

    expect(settled[1]).toMatchObject({ kind: 'fill-blank', word: A })
    // B has no example to blank out: the app has it typed from its meaning.
    expect(settled[2]).toEqual({ kind: 'type-term', word: B })
  })
})
