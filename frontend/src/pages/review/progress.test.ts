import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import type { ReviewResult } from '../../types/review.ts'
import {
  deliver,
  forgetDeliveries,
  markSent,
  nextBatch,
  recordAnswer,
  withDeliveries,
  type RecordedAnswer,
} from './progress.ts'

vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { record: vi.fn() } }))
const record = vi.mocked(reviewsApi.record)

const AT = new Date('2026-03-01T09:00:00.000Z')
const answerAbout = (wordId: string, correct = true) =>
  recordAnswer(wordId, 'type-term', correct, 2_000, AT)

const comeback = (wordId: string): ReviewResult => ({
  wordId,
  due: '2026-03-05T09:00:00.000Z',
  state: 'review',
})

beforeEach(() => {
  forgetDeliveries()
  record.mockReset()
  record.mockImplementation(async (answers) => answers.map((one) => comeback(one.wordId)))
})

describe('recordAnswer', () => {
  it('keeps what the API takes, unsent, with an id of its own', () => {
    const one = answerAbout('w1')
    expect(one).toMatchObject({
      wordId: 'w1',
      kind: 'type-term',
      correct: true,
      ms: 2_000,
      answeredAt: '2026-03-01T09:00:00.000Z',
      sent: false,
    })
    expect(answerAbout('w1').id).not.toBe(one.id)
  })

  it('keeps the time within what the API accepts', () => {
    expect(recordAnswer('w1', 'type-term', true, -5, AT).ms).toBe(0)
    expect(recordAnswer('w1', 'type-term', true, 9_000_000, AT).ms).toBe(3_600_000)
    expect(recordAnswer('w1', 'type-term', true, 1234.6, AT).ms).toBe(1235)
  })

  it('notes a spelling slip only when there was one', () => {
    expect(recordAnswer('w1', 'type-term', true, 2_000, AT, true).typo).toBe(true)
    expect(answerAbout('w1')).not.toHaveProperty('typo')
    expect(recordAnswer('w1', 'type-term', true, 2_000, AT, false)).not.toHaveProperty('typo')
  })

  it('notes the word picked by mistake only when there was one', () => {
    expect(recordAnswer('w1', 'choose-term', false, 2_000, AT, false, 'w2').chosenWordId).toBe('w2')
    expect(answerAbout('w1', false)).not.toHaveProperty('chosenWordId')
  })
})

describe('deliver', () => {
  it('sends only what the API takes, and never the same answer twice', async () => {
    const one = answerAbout('w1')
    await expect(deliver([one])).resolves.toEqual([comeback('w1')])
    expect(record).toHaveBeenCalledWith([
      { wordId: 'w1', kind: 'type-term', correct: true, ms: 2_000, answeredAt: AT.toISOString() },
    ])

    await expect(deliver([one])).resolves.toEqual([])
    expect(record).toHaveBeenCalledTimes(1)
    expect(nextBatch([one])).toEqual([])
  })

  it('sends typo: true with an answer that had a spelling slip', async () => {
    await deliver([recordAnswer('w1', 'listen-type', true, 2_000, AT, true)])
    expect(record).toHaveBeenCalledWith([
      {
        wordId: 'w1',
        kind: 'listen-type',
        correct: true,
        typo: true,
        ms: 2_000,
        answeredAt: AT.toISOString(),
      },
    ])
  })

  it('sends the word picked by mistake with a wrong answer', async () => {
    await deliver([recordAnswer('w1', 'choose-term', false, 2_000, AT, false, 'w2')])
    expect(record).toHaveBeenCalledWith([
      {
        wordId: 'w1',
        kind: 'choose-term',
        correct: false,
        chosenWordId: 'w2',
        ms: 2_000,
        answeredAt: AT.toISOString(),
      },
    ])
  })

  it('marks failed answers so they are sent again', async () => {
    record.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    const one = answerAbout('w1')
    // What the review keeps while the request is out.
    const kept = markSent([one], [one])

    await expect(deliver([one])).rejects.toBeInstanceOf(ApiError)
    expect(withDeliveries(kept)[0]!.sent).toBe(false)

    await deliver([one])
    expect(record).toHaveBeenCalledTimes(2)
    expect(withDeliveries(kept)[0]!.sent).toBe(true)
  })

  it('sends one request at a time, in order', async () => {
    let finishFirst = () => {}
    record.mockImplementationOnce(
      (answers) =>
        new Promise((resolve) => {
          finishFirst = () => resolve(answers.map((one) => comeback(one.wordId)))
        }),
    )
    const first = deliver([answerAbout('w1')])
    const second = deliver([answerAbout('w2')])
    await Promise.resolve()
    expect(record).toHaveBeenCalledTimes(1)

    finishFirst()
    await Promise.all([first, second])
    expect(record).toHaveBeenCalledTimes(2)
    expect(record.mock.calls[1]![0]).toMatchObject([{ wordId: 'w2' }])
  })

  it('saves the other words when one was deleted, and drops its answers', async () => {
    // The server refuses a batch that names a deleted word, and saves nothing of it.
    record.mockImplementation(async (answers) => {
      if (answers.some((one) => one.wordId === 'gone')) throw new ApiError(404, 'Word not found.')
      return answers.map((one) => comeback(one.wordId))
    })
    const answers: RecordedAnswer[] = [answerAbout('w1'), answerAbout('gone'), answerAbout('w2')]

    await expect(deliver(answers)).resolves.toEqual([comeback('w1'), comeback('w2')])
    // The batch, then each word on its own.
    expect(record).toHaveBeenCalledTimes(4)
    expect(nextBatch(answers)).toEqual([])
  })
})
