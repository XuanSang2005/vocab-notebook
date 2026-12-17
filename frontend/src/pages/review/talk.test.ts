import { beforeEach, describe, expect, it, vi } from 'vitest'
import { writeTalk } from '../../api/talk.ts'
import type { DueItem, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { forgetTalk, forgetTalks, outcomeOf, pickTalkWords, talkFor, TALK_WORDS } from './talk.ts'

vi.mock('../../api/talk.ts', () => ({ writeTalk: vi.fn() }))
const write = vi.mocked(writeTalk)

function word(id: string, topicId: string | null = 't'): Word {
  return {
    id,
    term: id,
    meaning: `meaning of ${id}`,
    example: null,
    tags: [],
    topicId,
    createdAt: '2026-01-01T10:00:00Z',
  }
}

const at = (state: ReviewStateName, one: Word): DueItem => ({
  word: one,
  review: { due: state === 'new' ? null : '2026-01-05T10:00:00Z', state, reps: 1, lapses: 0 },
})

const ids = (picked: Word[] | null) => picked?.map((one) => one.id)

describe('pickTalkWords', () => {
  const words = Array.from({ length: 10 }, (_, index) => word(`w${index}`))

  it(`needs at least ${TALK_WORDS.min} words`, () => {
    expect(pickTalkWords(words.slice(0, 3).map((one) => at('review', one)))).toBeNull()
    expect(pickTalkWords([])).toBeNull()
  })

  it(`takes at most ${TALK_WORDS.max} of one topic, in the order the server ranked them`, () => {
    expect(ids(pickTalkWords(words.map((one) => at('review', one))))).toEqual(
      words.slice(0, 8).map((one) => one.id),
    )
  })

  it('puts words met before ahead of new ones, and uses new ones to make up the number', () => {
    const due = [
      at('new', words[0]!),
      at('review', words[1]!),
      at('new', words[2]!),
      at('relearning', words[3]!),
      at('learning', words[4]!),
    ]
    expect(ids(pickTalkWords(due))).toEqual(['w1', 'w3', 'w4', 'w0', 'w2'])
  })

  it('keeps to one topic when one has enough words due, so the questions make one talk', () => {
    const due = [
      at('review', word('work1', 'work')),
      at('review', word('food1', 'food')),
      at('review', word('food2', 'food')),
      at('review', word('speaking1', 'speaking')),
      at('review', word('food3', 'food')),
      at('new', word('food4', 'food')),
      at('review', word('work2', 'work')),
    ]
    expect(ids(pickTalkWords(due))).toEqual(['food1', 'food2', 'food3', 'food4'])
  })

  it('mixes only the minimum when no topic has enough words', () => {
    const due = ['a', 'b', 'c', 'd', 'e'].map((topic) => at('review', word(topic, topic)))
    expect(ids(pickTalkWords(due))).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('outcomeOf', () => {
  it.each([
    ['correct', { correct: true, typo: false }],
    ['minor', { correct: true, typo: true }],
    ['wrong', { correct: false, typo: false }],
  ] as const)('saves %s as %o', (verdict, outcome) => {
    expect(outcomeOf(verdict)).toEqual(outcome)
  })
})

describe('talkFor', () => {
  const four = ['a', 'b', 'c', 'd'].map((id) => word(id))

  beforeEach(() => {
    forgetTalks()
    write.mockReset()
  })

  it('asks Penny once for the same words, until the talk is forgotten', async () => {
    write.mockResolvedValue({ questions: [] })

    await talkFor(four)
    await talkFor(four)
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith(['a', 'b', 'c', 'd'])

    forgetTalk(four)
    await talkFor(four)
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('forgets a request that failed, so trying again asks again', async () => {
    write.mockRejectedValueOnce(new Error('busy')).mockResolvedValue({ questions: [] })

    await expect(talkFor(four)).rejects.toThrow('busy')
    await talkFor(four)
    expect(write).toHaveBeenCalledTimes(2)
  })
})
