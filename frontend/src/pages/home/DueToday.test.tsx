import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import type { ReviewSummary } from '../../types/review.ts'
import { DueToday } from './DueToday.tsx'

vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { summary: vi.fn() } }))
// Penny is connected, so the story review can be offered (she writes the story).
vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: true }))
const getSummary = vi.mocked(reviewsApi.summary)

const HOUR = 60 * 60_000

const summary = (counts: Partial<ReviewSummary>): ReviewSummary => ({
  dueNow: 0,
  dueToday: 0,
  newCount: 0,
  reviewedToday: 0,
  nextDueAt: null,
  ...counts,
})

function renderPanel() {
  return render(
    <MemoryRouter>
      <DueToday />
    </MemoryRouter>,
  )
}

const panel = () => screen.getByRole('region', { name: 'due today' })

beforeEach(() => {
  getSummary.mockReset()
})

describe('DueToday', () => {
  it('shows a quiet placeholder while the counts load', () => {
    getSummary.mockReturnValue(new Promise(() => {}))
    renderPanel()

    expect(panel()).toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(getSummary).toHaveBeenCalledWith()
  })

  it('counts the words due today and the new ones, with a link to review them', async () => {
    getSummary.mockResolvedValue(summary({ dueNow: 9, dueToday: 12, newCount: 8 }))
    renderPanel()

    expect(await screen.findByText('12 words due today')).toBeInTheDocument()
    expect(screen.getByText('8 new')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review now' })).toHaveAttribute('href', '/app/review')
    expect(panel()).not.toHaveAttribute('aria-busy')
  })

  it('offers a review with a story when at least four words can be reviewed', async () => {
    getSummary.mockResolvedValue(summary({ dueNow: 2, dueToday: 2, newCount: 2 }))
    renderPanel()

    expect(await screen.findByRole('link', { name: 'Review with a story' })).toHaveAttribute(
      'href',
      '/app/review/story',
    )
    expect(screen.getByRole('link', { name: 'Talk with Penny' })).toHaveAttribute(
      'href',
      '/app/review/talk',
    )
  })

  it('does not offer a story with fewer than four words to review', async () => {
    getSummary.mockResolvedValue(summary({ dueNow: 2, dueToday: 2, newCount: 1 }))
    renderPanel()

    expect(await screen.findByRole('link', { name: 'Review now' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review with a story' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Talk with Penny' })).not.toBeInTheDocument()
  })

  it('offers the new words when none is due', async () => {
    getSummary.mockResolvedValue(summary({ newCount: 1 }))
    renderPanel()

    expect(await screen.findByText('1 word to learn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review now' })).toBeInTheDocument()
  })

  it('says all is caught up, and when the next review is', async () => {
    getSummary.mockResolvedValue(
      summary({
        reviewedToday: 6,
        nextDueAt: new Date(Date.now() + 3 * HOUR + 5_000).toISOString(),
      }),
    )
    renderPanel()

    expect(await screen.findByText('All caught up')).toBeInTheDocument()
    expect(screen.getByText('Next review in 3 hours. 6 words reviewed today.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review now' })).not.toBeInTheDocument()
  })

  it('tells words due later today apart from words due now', async () => {
    getSummary.mockResolvedValue(
      summary({ dueToday: 2, nextDueAt: new Date(Date.now() + 2 * HOUR).toISOString() }),
    )
    renderPanel()

    expect(await screen.findByText('2 words due later today')).toBeInTheDocument()
    expect(screen.getByText('Next review in 2 hours.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review now' })).not.toBeInTheDocument()
  })

  it('shows nothing for a notebook without words', async () => {
    const loaded = Promise.resolve(summary({}))
    getSummary.mockReturnValue(loaded)
    const view = renderPanel()
    await loaded
    await vi.waitFor(() => expect(view.container).toBeEmptyDOMElement())
  })

  it('says quietly that the counts did not load, and loads them again on request', async () => {
    getSummary.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    getSummary.mockResolvedValueOnce(summary({ dueNow: 3, dueToday: 3 }))
    const user = userEvent.setup()
    renderPanel()

    expect(await screen.findByText('Today’s reviews did not load.')).toBeInTheDocument()
    // Not an alert: the rest of the page works without it.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('3 words due today')).toBeInTheDocument()
  })
})
