import { beforeEach, describe, expect, it, vi } from 'vitest'
import { practiceQuestions, type WrittenQuestion } from '../../api/agent.ts'
import type { DueItem, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import {
  clearPrepared,
  forgetPrepared,
  prepare,
  prepareFor,
  preparedFor,
  written,
} from './prepared.ts'

vi.mock('../../api/agent.ts', () => ({ practiceQuestions: vi.fn() }))
const write = vi.mocked(practiceQuestions)

function word(id: string): Word {
  return {
    id,
    term: `term ${id}`,
    meaning: `meaning ${id}`,
    example: null,
    tags: [],
    topicId: null,
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

const translation = (wordId: string): WrittenQuestion => ({
  wordId,
  kind: 'translate',
  vietnamese: `câu ${wordId}`,
  reference: `sentence ${wordId}`,
})

const A = word('a')
const B = word('b')

beforeEach(() => {
  clearPrepared()
  write.mockReset()
  // Everything random leaves an order as it was.
  vi.spyOn(Math, 'random').mockReturnValue(0.999)
})

describe('prepared questions', () => {
  it('asks once for each question, a few per request, and hands out the written ones', async () => {
    write.mockImplementation(async (items) => items.map((item) => translation(item.wordId)))
    const words = ['1', '2', '3', '4', '5'].map(word)

    prepare(words.map((one) => ({ word: one, kind: 'translate' as const })))
    prepare([{ word: words[0]!, kind: 'translate' }])

    expect(write).toHaveBeenCalledTimes(2)
    expect(write.mock.calls[0]![0]).toHaveLength(4)
    expect(write.mock.calls[1]![0]).toEqual([{ wordId: '5', kind: 'translate' }])
    expect(preparedFor(words[0]!)).toEqual({ kind: 'translate', question: null })

    expect(await written([{ word: words[4]!, kind: 'translate' }])).toEqual([translation('5')])
    expect(preparedFor(words[4]!)).toEqual({ kind: 'translate', question: translation('5') })
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('forgets a question Penny could not write, so it can be asked for again', async () => {
    write.mockRejectedValueOnce(new Error('offline'))
    write.mockResolvedValueOnce([translation('a')])

    expect(await written([{ word: A, kind: 'translate' }])).toEqual([])
    expect(preparedFor(A)).toBeNull()

    expect(await written([{ word: A, kind: 'translate' }])).toEqual([translation('a')])
  })

  it('leaves out a question Penny did not write, and keeps the others', async () => {
    write.mockResolvedValue([translation('b')])

    expect(
      await written([
        { word: A, kind: 'translate' },
        { word: B, kind: 'translate' },
      ]),
    ).toEqual([translation('b')])
    expect(preparedFor(A)).toBeNull()
  })

  it('ignores a question about an older text of the word, and asks again', async () => {
    write.mockResolvedValue([translation('a')])
    await written([{ word: A, kind: 'translate' }])
    const edited = { ...A, meaning: 'something else' }

    expect(preparedFor(edited)).toBeNull()
    prepare([{ word: edited, kind: 'translate' }])
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('forgets an answered question, and everything on clear', async () => {
    write.mockImplementation(async (items) => items.map((item) => translation(item.wordId)))
    await written([
      { word: A, kind: 'translate' },
      { word: B, kind: 'translate' },
    ])

    forgetPrepared('a', 'translate')
    expect(preparedFor(A)).toBeNull()
    expect(preparedFor(B)).not.toBeNull()

    clearPrepared()
    expect(preparedFor(B)).toBeNull()
  })

  it('keeps written questions in sessionStorage, for a reload of the tab', async () => {
    write.mockResolvedValue([translation('a')])
    await written([{ word: A, kind: 'translate' }])

    const saved = JSON.parse(window.sessionStorage.getItem('inkling:prepared-questions')!)
    expect(saved).toEqual([
      expect.objectContaining({ wordId: 'a', kind: 'translate', question: translation('a') }),
    ])
  })
})

describe('prepareFor', () => {
  const due = (one: Word, state: ReviewStateName): DueItem => ({
    word: one,
    review: { due: null, state, reps: 1, lapses: 0 },
  })

  it('asks for the written kinds of the words past new, as the review would choose them', () => {
    write.mockReturnValue(new Promise(() => {}))
    const [n, l1, l2, r1, r2] = ['n', 'l1', 'l2', 'r1', 'r2'].map(word)

    prepareFor([
      due(n!, 'new'),
      due(l1!, 'learning'),
      due(l2!, 'relearning'),
      due(r1!, 'review'),
      due(r2!, 'review'),
    ])

    // Learning words take turns with context-blank and pick-usage; learned ones start with
    // translate, then write-sentence, which needs nothing written.
    expect(write.mock.calls.flatMap(([items]) => items)).toEqual([
      { wordId: 'l1', kind: 'context-blank' },
      { wordId: 'l2', kind: 'pick-usage' },
      { wordId: 'r1', kind: 'translate' },
    ])
  })

  it('leaves alone a word that already has a question', () => {
    write.mockReturnValue(new Promise(() => {}))
    prepare([{ word: A, kind: 'pick-usage' }])

    prepareFor([due(A, 'learning'), due(B, 'learning')])

    expect(write).toHaveBeenCalledTimes(2)
    expect(write.mock.calls[1]![0]).toEqual([{ wordId: 'b', kind: 'context-blank' }])
  })
})
