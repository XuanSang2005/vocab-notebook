import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { progressApi } from '../../api/progress.ts'
import type { ProgressStats, StatsDay } from '../../types/progress.ts'
import { StatsPage } from './StatsPage.tsx'

vi.mock('../../api/progress.ts', () => ({ progressApi: { stats: vi.fn(), get: vi.fn() } }))
const getStats = vi.mocked(progressApi.stats)
const getProgress = vi.mocked(progressApi.get)

const progress = (streak: number, bestStreak: number) => ({
  goal: 10,
  reviewedToday: 0,
  todayDone: false,
  streak,
  bestStreak,
  days: [],
})

/** 79 days, Monday 22 December 2025 to Tuesday 10 March 2026, with `reviewed` on some. */
function calendar(reviewed: Record<string, number> = {}): StatsDay[] {
  const start = Date.UTC(2025, 11, 22)
  return Array.from({ length: 79 }, (_, index) => {
    const date = new Date(start + index * 86_400_000).toISOString().slice(0, 10)
    const count = reviewed[date] ?? 0
    return { date, reviewed: count, answers: count * 2 }
  })
}

const weeks = (added: number[] = []) =>
  Array.from({ length: 12 }, (_, index) => ({
    weekStart: new Date(Date.UTC(2025, 11, 22) + index * 7 * 86_400_000).toISOString().slice(0, 10),
    added: added[index] ?? 0,
  }))

const stats = (fields: Partial<ProgressStats> = {}): ProgressStats => ({
  totals: { words: 42, topics: 3, answers: 120 },
  days: calendar({ '2026-03-08': 5, '2026-03-10': 12 }),
  accuracy: { overall: { answers: 120, correct: 90 }, last30Days: { answers: 40, correct: 34 } },
  mastery: { new: 10, learning: 6, relearning: 2, review: 24 },
  wordsAdded: weeks([0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 5, 2]),
  hardest: [
    {
      id: 'w1',
      term: 'ubiquitous',
      meaning: 'found everywhere',
      lapses: 2,
      answers: 6,
      correct: 3,
    },
    {
      id: 'w2',
      term: 'ephemeral',
      meaning: 'lasting a short time',
      lapses: 0,
      answers: 4,
      correct: 3,
    },
  ],
  ...fields,
})

function renderPage() {
  return render(
    <MemoryRouter>
      <StatsPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getStats.mockReset()
  getProgress.mockReset()
  // The streak never arrives unless a test says otherwise; the page works without it.
  getProgress.mockReturnValue(new Promise(() => {}))
  // As if the person asked for less motion: numbers and charts show their final values at once.
  vi.stubGlobal(
    'matchMedia',
    (query: string) => ({ matches: query.includes('reduce'), media: query }) as MediaQueryList,
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('StatsPage', () => {
  it('says it is loading while the numbers are on their way', () => {
    getStats.mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Statistics' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading your statistics…')
    expect(document.title).toBe('Statistics · Inkling')
  })

  it('shows the totals, the calendar, the states, the right answers and the weeks', async () => {
    getStats.mockResolvedValue(stats())
    renderPage()

    // Each number is the description (dd) of its name (dt).
    expect(
      (await screen.findByText('words in your notebook')).nextElementSibling,
    ).toHaveTextContent('42')
    expect(screen.getByText('Topics').nextElementSibling).toHaveTextContent('3')
    expect(screen.getByText('Answers given').nextElementSibling).toHaveTextContent('120')
    expect(screen.getByText('Days studied').nextElementSibling).toHaveTextContent('2')

    const calendarCard = screen.getByRole('region', { name: 'Reviews, last 12 weeks' })
    expect(calendarCard).toHaveTextContent(
      'Reviews on 2 days of the last 79. Busiest day: Tue 10 Mar, 12 words.',
    )

    const mastery = screen.getByRole('region', { name: 'Where your words stand' })
    expect(within(mastery).getByText('Learned').closest('li')).toHaveTextContent(
      /^Learned24 ?24 words, ?57%$/,
    )
    expect(within(mastery).getByText('New').closest('li')).toHaveTextContent(
      /^New10 ?10 words, ?24%$/,
    )
    // The ring's middle: the share of learned words.
    expect(mastery).toHaveTextContent('57%learned')

    expect(screen.getByRole('meter', { name: 'Last 30 days: right answers' })).toHaveAttribute(
      'aria-valuenow',
      '85',
    )
    expect(screen.getByText('34 of 40 answers right')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'All time: right answers' })).toHaveAttribute(
      'aria-valuenow',
      '75',
    )
    // The streak is left out until it loads.
    expect(screen.queryByText(/in a row/)).not.toBeInTheDocument()

    const added = screen.getByRole('region', { name: 'Words added each week' })
    expect(within(added).getByText('This week: 2 words')).toBeInTheDocument()
    expect(within(added).getByText('Week of 29 Dec: 3 words')).toBeInTheDocument()
  })

  it('shows the streak and the best one once it loads', async () => {
    getStats.mockResolvedValue(stats())
    getProgress.mockResolvedValue(progress(4, 9))
    renderPage()

    expect((await screen.findByText(/in a row/)).closest('p')).toHaveTextContent(
      '4 days in a row, best 9',
    )
  })

  it('invites a learner without a streak to start one', async () => {
    getStats.mockResolvedValue(stats())
    getProgress.mockResolvedValue(progress(0, 3))
    renderPage()

    expect(await screen.findByText(/start a streak/)).toHaveTextContent(
      'Reach today’s goal to start a streak · best 3',
    )
  })

  it('links each of the hardest words to its page, and says why it is there', async () => {
    getStats.mockResolvedValue(stats())
    renderPage()

    const hardest = await screen.findByRole('region', { name: 'Hardest words' })
    const [all, ...links] = within(hardest).getAllByRole('link')
    expect(all).toHaveAccessibleName('All missed words')
    expect(all).toHaveAttribute('href', '/app/review/missed')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/app/words/w1',
      '/app/words/w2',
    ])
    expect(links[0]).toHaveTextContent('forgotten 2 times, 3 of 6 wrong')
    expect(links[1]).toHaveTextContent('1 of 4 wrong')
  })

  it('explains the empty cards to a learner who has words but no reviews yet', async () => {
    getStats.mockResolvedValue(
      stats({
        totals: { words: 3, topics: 0, answers: 0 },
        days: calendar(),
        accuracy: { overall: { answers: 0, correct: 0 }, last30Days: { answers: 0, correct: 0 } },
        mastery: { new: 3, learning: 0, relearning: 0, review: 0 },
        hardest: [],
      }),
    )
    renderPage()

    expect(
      await screen.findByText('Review some words and the calendar fills in, one square per day.'),
    ).toBeInTheDocument()
    expect(screen.getByText('No reviews in the last 12 weeks.')).toBeInTheDocument()
    expect(screen.getByText('No answers yet. Take a review to see how you do.')).toBeInTheDocument()
    expect(
      screen.getByText('No trouble so far. Words you miss in a review will show up here.'),
    ).toBeInTheDocument()
  })

  it('shows a brand-new learner a single empty page with the way to their topics', async () => {
    getStats.mockResolvedValue(
      stats({ totals: { words: 0, topics: 0, answers: 0 }, days: calendar(), hardest: [] }),
    )
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Nothing to count yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to your topics' })).toHaveAttribute('href', '/app')
    expect(screen.queryByRole('region', { name: 'Hardest words' })).not.toBeInTheDocument()
  })

  it('says the numbers did not load, and loads them again on request', async () => {
    getStats.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    getStats.mockResolvedValueOnce(stats())
    const user = userEvent.setup()
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Your statistics did not load')
    expect(alert).toHaveTextContent('Cannot reach the server.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Hardest words' })).toBeInTheDocument()
  })
})
