import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import {
  aiKindsFor,
  AI_KIND_WEIGHTS,
  levelOf,
  pendingItems,
  planQuiz,
  settlePending,
  turnOrder,
  type Level,
} from './plan.ts'
import { KINDS, type AiKind, type Question, type Random } from './quiz.ts'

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

/** A "random" source that is the same on every run, but mixes things up. */
function seeded(seed: number): Random {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}

/** How many times each kind comes up in `kinds`. */
function counts(kinds: readonly AiKind[]): Record<string, number> {
  const tally: Record<string, number> = {}
  for (const kind of kinds) tally[kind] = (tally[kind] ?? 0) + 1
  return tally
}

describe('turnOrder', () => {
  it('gives each kind as many turns as its weight', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(counts(turnOrder(AI_KIND_WEIGHTS.review, seeded(seed)))).toEqual({
        translate: 2,
        'write-sentence': 1,
        'answer-question': 1,
        'context-blank': 1,
        'pick-usage': 1,
      })
    }
  })

  it('never gives a kind two turns in a row, not even across the end of a round', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const round = turnOrder(AI_KIND_WEIGHTS.review, seeded(seed))
      const twice = [...round, ...round]
      for (let place = 1; place < twice.length; place++) {
        expect(twice[place]).not.toBe(twice[place - 1])
      }
    }
  })

  it('shuffles the kinds, so a review does not always start with the same one', () => {
    const firsts = new Set(
      Array.from({ length: 30 }, (_, seed) => turnOrder(AI_KIND_WEIGHTS.review, seeded(seed))[0]),
    )
    expect(firsts.size).toBeGreaterThan(2)
  })
})

describe('aiKindsFor', () => {
  const many = (level: 'learning' | 'review', count: number) =>
    Array.from({ length: count }, (_, index) => ({ word: word(`${level}${index}`), level }))

  it('asks a learned word to translate a third of the time, twice as often as each other kind', () => {
    const kinds = aiKindsFor(many('review', 60), seeded(7)).map((one) => one.kind)

    expect(counts(kinds)).toEqual({
      translate: 20,
      'write-sentence': 10,
      'answer-question': 10,
      'context-blank': 10,
      'pick-usage': 10,
    })
  })

  it('asks a word being learned to translate too, as often as each of its other kinds', () => {
    const kinds = aiKindsFor(many('learning', 30), seeded(7)).map((one) => one.kind)

    expect(counts(kinds)).toEqual({ translate: 10, 'context-blank': 10, 'pick-usage': 10 })
  })

  it('takes turns per level, so both levels get their share in a mixed review', () => {
    const words = many('learning', 6).flatMap((learning, index) => [
      learning,
      ...many('review', 6).slice(index, index + 1),
    ])
    const kinds = aiKindsFor(words, seeded(3))
    const reviewKinds = kinds.filter((_, index) => index % 2 === 1).map((one) => one.kind)
    const learningKinds = kinds.filter((_, index) => index % 2 === 0).map((one) => one.kind)

    expect(counts(reviewKinds).translate).toBe(2)
    expect(counts(learningKinds)).toEqual({ translate: 2, 'context-blank': 2, 'pick-usage': 2 })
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
      { word: B, kind: 'translate' },
      { word: C, kind: 'pick-usage' },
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
    { word: A, kind: 'context-blank' as const },
    { word: B, kind: 'translate' as const },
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

  it('asks a question to answer the app’s way when Penny could not write it', () => {
    const waiting: Question[] = [{ kind: 'pending', word: A, want: 'answer-question' }]
    const settled = settlePending(waiting, [{ word: A, kind: 'answer-question' }], [], POOL, last)

    expect(settled[0]).toMatchObject({ kind: 'fill-blank', word: A })
  })

  it('puts in a question to answer that Penny wrote', () => {
    const waiting: Question[] = [{ kind: 'pending', word: B, want: 'answer-question' }]
    const settled = settlePending(
      waiting,
      [{ word: B, kind: 'answer-question' }],
      [
        {
          wordId: 'b',
          kind: 'answer-question',
          question: 'What do you do before a big day?',
          sample: 'I sleep early.',
        },
      ],
      POOL,
      last,
    )

    expect(settled[0]).toEqual({
      kind: 'answer-question',
      word: B,
      question: 'What do you do before a big day?',
      sample: 'I sleep early.',
    })
  })

  it('asks every word asked about the app’s way when the request failed', () => {
    const settled = settlePending(queue, asked, null, POOL, last)

    expect(settled[1]).toMatchObject({ kind: 'fill-blank', word: A })
    // B has no example to blank out: the app has it typed from its meaning.
    expect(settled[2]).toEqual({ kind: 'type-term', word: B })
  })
})
