import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pickKeyWords } from '../../api/keyWords.ts'
import type { Word } from '../../types/word.ts'
import { fillKeyWords, forgetKeyWords } from './keyWords.ts'

vi.mock('../../api/keyWords.ts', () => ({ KEY_WORDS_AT_ONCE: 2, pickKeyWords: vi.fn() }))
const pick = vi.mocked(pickKeyWords)

const word = (id: string, term: string, focus: string | null = null): Word => ({
  id,
  term,
  meaning: 'x',
  example: null,
  focus,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
})

const MEET = word('m', 'meet hygiene standards')
const PATH = word('p', 'a clear career path')
const SLEEP = word('s', 'get a better night’s sleep')

beforeEach(() => {
  forgetKeyWords()
  pick.mockReset()
})

describe('fillKeyWords', () => {
  it('asks only about phrases without key words, at most a request’s worth', async () => {
    pick.mockResolvedValue([{ id: 'm', focus: 'meet' }])

    const picked = await fillKeyWords([
      word('g', 'giddy'),
      word('d', 'smell awful', 'awful'),
      MEET,
      PATH,
      SLEEP,
    ])

    expect(pick).toHaveBeenCalledWith(['m', 'p'])
    expect(picked).toEqual(new Map([['m', 'meet']]))
  })

  it('asks about a word once per tab, sharing a request on its way', async () => {
    pick.mockResolvedValue([{ id: 'm', focus: 'meet' }])

    const [first, second] = await Promise.all([fillKeyWords([MEET]), fillKeyWords([MEET])])
    await fillKeyWords([MEET])

    expect(pick).toHaveBeenCalledTimes(1)
    expect(first).toEqual(new Map([['m', 'meet']]))
    expect(second).toEqual(new Map([['m', 'meet']]))
  })

  it('never rejects, and asks nothing when there is nothing to ask', async () => {
    pick.mockRejectedValue(new Error('offline'))

    expect(await fillKeyWords([MEET])).toEqual(new Map())
    expect(await fillKeyWords([word('g', 'giddy')])).toEqual(new Map())
    expect(pick).toHaveBeenCalledTimes(1)
  })
})
