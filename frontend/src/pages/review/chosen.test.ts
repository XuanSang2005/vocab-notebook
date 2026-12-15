import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import { chosenWordId } from './chosen.ts'
import type { Question } from './quiz.ts'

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
const CAUSE = word('w3', 'cause')

describe('chosenWordId (the word taken for the asked one)', () => {
  it('is the option picked by mistake in pick the word and pick the meaning', () => {
    for (const kind of ['choose-term', 'choose-meaning'] as const) {
      const question: Question = { kind, word: EFFECT, options: [AFFECT, EFFECT, CAUSE] }
      expect(chosenWordId(question, 'w2')).toBe('w2')
      expect(chosenWordId(question, 'w1')).toBeNull()
      // Not one of the options: nothing to say.
      expect(chosenWordId(question, 'w9')).toBeNull()
    }
  })

  it('is the word whose meaning was shown when true or false was answered "true" wrongly', () => {
    const wrongPair: Question = { kind: 'true-false', word: EFFECT, shown: AFFECT }
    expect(chosenWordId(wrongPair, true)).toBe('w2')
    expect(chosenWordId(wrongPair, false)).toBeNull()

    const truePair: Question = { kind: 'true-false', word: EFFECT, shown: EFFECT }
    expect(chosenWordId(truePair, false)).toBeNull()
  })

  it('is null for questions whose answers are not the learner’s words', () => {
    expect(chosenWordId({ kind: 'type-term', word: EFFECT }, 'affect')).toBeNull()
    expect(
      chosenWordId(
        {
          kind: 'pick-usage',
          word: EFFECT,
          options: [
            { sentence: 'a', note: '' },
            { sentence: 'b', note: '' },
            { sentence: 'c', note: '' },
          ],
          answer: 0,
        },
        '1',
      ),
    ).toBeNull()
  })
})
