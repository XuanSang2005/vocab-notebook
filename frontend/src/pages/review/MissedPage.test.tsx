import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reviewsApi } from '../../api/reviews.ts'
import { ApiError } from '../../api/words.ts'
import type { MissedWord, ReviewStateName } from '../../types/review.ts'
import { MissedPage } from './MissedPage.tsx'

vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { missed: vi.fn() } }))
// The pairs of words mixed up have tests of their own (ConfusionsSection.test.tsx).
vi.mock('../../api/confusions.ts', () => ({ confusionsApi: { list: vi.fn(async () => []) } }))
const listMissed = vi.mocked(reviewsApi.missed)

const HOUR = 60 * 60_000

function entry(
  id: string,
  term: string,
  misses: number,
  hoursAgo: number,
  state: ReviewStateName,
): MissedWord {
  return {
    word: {
      id,
      term,
      meaning: `meaning of ${term}`,
      example: null,
      tags: [],
      topicId: null,
      createdAt: '2026-01-01T10:00:00.000Z',
    },
    review: { due: null, state, reps: 3, lapses: 1 },
    misses,
    lastMissedAt: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
  }
}

function renderPage(path = '/app/review/missed') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/review/missed" element={<MissedPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  listMissed.mockReset()
})

describe('MissedPage', () => {
  it('lists the words missed in the last 7 days, and offers to review them', async () => {
    listMissed.mockResolvedValue([
      entry('w1', 'layover', 3, 2, 'relearning'),
      entry('w2', 'giddy', 1, 30, 'review'),
    ])
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('Loading your missed words…')
    expect(await screen.findByRole('heading', { name: '2 words missed' })).toBeInTheDocument()
    expect(listMissed).toHaveBeenCalledWith({ days: 7 })
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    const rows = within(screen.getByRole('list')).getAllByRole('link')
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(['/app/words/w1', '/app/words/w2'])
    expect(rows[0]).toHaveTextContent('layover')
    expect(rows[0]).toHaveTextContent('missed 3 times · 2 hours ago')
    expect(rows[0]).toHaveTextContent('learning again')
    expect(rows[1]).toHaveTextContent('missed once · yesterday')
    expect(rows[1]).toHaveTextContent('learned since')

    expect(screen.getByRole('link', { name: 'Review them' })).toHaveAttribute(
      'href',
      '/app/review?missed=7',
    )
  })

  it('looks back 30 days on request', async () => {
    const user = userEvent.setup()
    listMissed.mockResolvedValue([entry('w1', 'layover', 1, 2, 'learning')])
    renderPage()
    await screen.findByRole('heading', { name: '1 word missed' })

    await user.click(screen.getByRole('button', { name: 'Last 30 days' }))

    expect(listMissed).toHaveBeenLastCalledWith({ days: 30 })
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await screen.findByRole('link', { name: 'Review it' })).toHaveAttribute(
      'href',
      '/app/review?missed=30',
    )
  })

  it('reviews at most 20, and says so', async () => {
    listMissed.mockResolvedValue(
      Array.from({ length: 23 }, (_, index) => entry(`w${index}`, `term${index}`, 1, 2, 'review')),
    )
    renderPage()

    expect(await screen.findByRole('link', { name: 'Review the top 20' })).toBeInTheDocument()
  })

  it('reads the period from the address, and falls back to 7 days for one it does not offer', async () => {
    listMissed.mockResolvedValue([])
    const { unmount } = renderPage('/app/review/missed?days=30')
    await screen.findByRole('heading', { name: 'No missed words' })
    expect(listMissed).toHaveBeenCalledWith({ days: 30 })
    unmount()

    renderPage('/app/review/missed?days=12')
    await screen.findByRole('heading', { name: 'No missed words' })
    expect(listMissed).toHaveBeenLastCalledWith({ days: 7 })
  })

  it('says so when nothing was missed', async () => {
    listMissed.mockResolvedValue([])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'No missed words' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Review/ })).not.toBeInTheDocument()
  })

  it('offers to try again when the list does not load', async () => {
    const user = userEvent.setup()
    listMissed.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    listMissed.mockResolvedValue([])
    renderPage()

    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /try again/i }))

    expect(await screen.findByRole('heading', { name: 'No missed words' })).toBeInTheDocument()
  })
})
