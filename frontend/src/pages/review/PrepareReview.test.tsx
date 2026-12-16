import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { practiceQuestions } from '../../api/agent.ts'
import { pickKeyWords } from '../../api/keyWords.ts'
import { reviewsApi } from '../../api/reviews.ts'
import type { Word } from '../../types/word.ts'
import { forgetKeyWords } from './keyWords.ts'
import { clearPrepared, preparedFor } from './prepared.ts'
import { keepReview, keptReview } from './resume.ts'
import { PrepareReview } from './PrepareReview.tsx'

vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: true, practiceQuestions: vi.fn() }))
vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { due: vi.fn() } }))
vi.mock('../../api/keyWords.ts', () => ({ KEY_WORDS_AT_ONCE: 30, pickKeyWords: vi.fn() }))
const pick = vi.mocked(pickKeyWords)
const write = vi.mocked(practiceQuestions)
const listDue = vi.mocked(reviewsApi.due)

const WORD: Word = {
  id: 'w1',
  term: 'keep up with',
  meaning: 'stay up to date',
  example: null,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
}

function renderShell() {
  return render(
    <MemoryRouter initialEntries={['/app']}>
      <Routes>
        <Route element={<PrepareReview />}>
          <Route path="/app" element={<p>Home</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  clearPrepared()
  forgetKeyWords()
  write.mockReset()
  listDue.mockReset()
  pick.mockReset().mockResolvedValue([])
  vi.spyOn(Math, 'random').mockReturnValue(0.999)
})

describe('PrepareReview', () => {
  it('has Penny write the next review’s questions as soon as a page opens', async () => {
    write.mockReturnValue(new Promise(() => {}))
    listDue.mockResolvedValue([
      { word: WORD, review: { due: null, state: 'learning', reps: 1, lapses: 0 } },
    ])

    renderShell()

    expect(screen.getByText('Home')).toBeInTheDocument()
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    expect(listDue).toHaveBeenCalledWith()
    expect(write).toHaveBeenCalledWith([{ wordId: 'w1', kind: 'context-blank' }])
    expect(preparedFor(WORD)).toEqual({ kind: 'context-blank', question: null })
  })

  it('has Penny pick the key words of due phrases first, then write the questions', async () => {
    let picked!: (words: Array<{ id: string; focus: string }>) => void
    pick.mockReturnValue(new Promise((resolve) => (picked = resolve)))
    write.mockReturnValue(new Promise(() => {}))
    const single: Word = { ...WORD, id: 'w2', term: 'giddy' }
    const done: Word = { ...WORD, id: 'w3', term: 'meet hygiene standards', focus: 'meet' }
    listDue.mockResolvedValue(
      [WORD, single, done].map((word) => ({
        word,
        review: { due: null, state: 'learning' as const, reps: 1, lapses: 0 },
      })),
    )

    renderShell()

    // Only the phrase without key words is asked about, and the questions wait for it.
    await vi.waitFor(() => expect(pick).toHaveBeenCalledWith(['w1']))
    expect(write).not.toHaveBeenCalled()
    picked([{ id: 'w1', focus: 'up with' }])
    await vi.waitFor(() => expect(write).toHaveBeenCalled())
  })

  it('writes the questions even when Penny cannot pick key words', async () => {
    pick.mockRejectedValue(new Error('busy'))
    write.mockReturnValue(new Promise(() => {}))
    listDue.mockResolvedValue([
      { word: WORD, review: { due: null, state: 'learning', reps: 1, lapses: 0 } },
    ])

    renderShell()

    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
  })

  it('stays quiet when the due words do not load', async () => {
    listDue.mockRejectedValue(new Error('offline'))

    renderShell()

    expect(screen.getByText('Home')).toBeInTheDocument()
    await vi.waitFor(() => expect(listDue).toHaveBeenCalled())
    expect(write).not.toHaveBeenCalled()
  })

  it('forgets the questions, and any review left part-way, when the person signs out', async () => {
    write.mockReturnValue(new Promise(() => {}))
    listDue.mockResolvedValue([
      { word: WORD, review: { due: null, state: 'learning', reps: 1, lapses: 0 } },
    ])
    window.localStorage.setItem('vocab-notebook:session', '{"name":"Sang"}')
    renderShell()
    await vi.waitFor(() => expect(preparedFor(WORD)).not.toBeNull())

    keepReview('', { step: 1 })

    window.localStorage.removeItem('vocab-notebook:session')
    window.dispatchEvent(new Event('vocab-notebook:session-changed'))

    expect(preparedFor(WORD)).toBeNull()
    expect(keptReview('')).toBeNull()
  })
})
