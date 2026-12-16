import { describe, expect, it } from 'vitest'
import type { WordComparison } from '../../types/confusion.ts'
import type { Word } from '../../types/word.ts'
import { pairQuestions } from './pairPractice.ts'

const word = (id: string, term: string): Word => ({
  id,
  term,
  meaning: `meaning of ${term}`,
  example: null,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
})

const EFFECT = word('w1', 'effect')
const AFFECT = word('w2', 'affect')

const CARD: WordComparison = {
  wordIds: ['w1', 'w2'],
  explanation: 'Khác nhau.',
  examples: [
    { wordId: 'w1', sentence: 'It had a big effect on prices.', answer: 'effect' },
    { wordId: 'w2', sentence: 'The rain affected our plans.', answer: 'affected' },
  ],
}

/** Leaves every list in its order: no shuffling. */
const keep = () => 0.99

describe('pairQuestions (which word fits the sentence?)', () => {
  it('makes one question per example, with the word blanked out and both words to pick', () => {
    const questions = pairQuestions(CARD, [EFFECT, AFFECT], keep)

    expect(questions).toEqual([
      {
        word: EFFECT,
        other: AFFECT,
        parts: ['It had a big ', ' on prices.'],
        answer: 'effect',
        options: [AFFECT, EFFECT],
      },
      {
        word: AFFECT,
        other: EFFECT,
        parts: ['The rain ', ' our plans.'],
        answer: 'affected',
        options: [AFFECT, EFFECT],
      },
    ])
  })

  it('works whichever order the words are given in', () => {
    const questions = pairQuestions(CARD, [AFFECT, EFFECT], keep)
    expect(questions.map((question) => question.word.id).sort()).toEqual(['w1', 'w2'])
  })

  it('leaves out an example it cannot blank out, or about a word not in the pair', () => {
    const odd: WordComparison = {
      ...CARD,
      examples: [
        { wordId: 'w1', sentence: 'No such word here.', answer: 'effect' },
        { wordId: 'w9', sentence: 'The rain affected our plans.', answer: 'affected' },
      ],
    }
    expect(pairQuestions(odd, [EFFECT, AFFECT], keep)).toEqual([])
  })
})
