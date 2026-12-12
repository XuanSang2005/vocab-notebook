import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { progressApi } from '../../api/progress.ts'
import type { Progress } from '../../types/progress.ts'
import { GoalPanel } from './GoalPanel.tsx'

vi.mock('../../api/progress.ts', () => ({ progressApi: { get: vi.fn(), setGoal: vi.fn() } }))
const getProgress = vi.mocked(progressApi.get)
const setGoal = vi.mocked(progressApi.setGoal)

const WEEK = ['2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09']

const progress = (fields: Partial<Progress> = {}): Progress => ({
  goal: 10,
  reviewedToday: 7,
  todayDone: false,
  streak: 4,
  bestStreak: 9,
  days: [
    ...WEEK.map((date, index) => ({ date, reviewed: index * 3 })),
    { date: '2026-03-10', reviewed: 7 },
  ],
  ...fields,
})

const panel = () => screen.getByRole('region', { name: 'today’s goal' })

beforeEach(() => {
  getProgress.mockReset()
  setGoal.mockReset()
})

describe('GoalPanel', () => {
  it('shows a quiet placeholder while the goal loads', () => {
    getProgress.mockReturnValue(new Promise(() => {}))
    render(<GoalPanel />)
    expect(panel()).toHaveAttribute('aria-busy', 'true')
  })

  it("shows today's words against the goal, the streak and the last 7 days", async () => {
    getProgress.mockResolvedValue(progress())
    render(<GoalPanel />)

    expect(await screen.findByText('7 of 10 words')).toBeInTheDocument()
    expect(screen.getByText('3 words to go today.')).toBeInTheDocument()
    expect(panel()).toHaveTextContent('4 days in a row')
    expect(screen.getByText('Best: 9 days')).toBeInTheDocument()

    const days = within(screen.getByRole('list', { name: 'The last 7 days' })).getAllByRole(
      'listitem',
    )
    expect(days).toHaveLength(7)
    expect(days[5]).toHaveTextContent('Mon 9 Mar: 15 words, goal reached')
    expect(days[6]).toHaveTextContent('Today: 7 words')
    expect(days[6]).not.toHaveTextContent('goal reached')
  })

  it('says when the goal is reached, and invites a start when there is no streak', async () => {
    getProgress.mockResolvedValue(
      progress({ reviewedToday: 12, todayDone: true, streak: 0, bestStreak: 0 }),
    )
    render(<GoalPanel />)

    expect(await screen.findByText('12 words today')).toBeInTheDocument()
    expect(screen.getByText('Goal of 10 reached.')).toBeInTheDocument()
    expect(screen.getByText('No streak yet. Reach the goal to start one.')).toBeInTheDocument()
    expect(screen.queryByText(/Best:/)).not.toBeInTheDocument()
  })

  it('changes the goal in place and shows the answer', async () => {
    getProgress.mockResolvedValue(progress())
    setGoal.mockResolvedValue(progress({ goal: 5, todayDone: true }))
    const user = userEvent.setup()
    render(<GoalPanel />)

    await user.click(await screen.findByRole('button', { name: 'Change goal' }))
    const input = screen.getByRole('spinbutton', { name: 'Words to review each day' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue(10)

    await user.clear(input)
    await user.type(input, '5')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(setGoal).toHaveBeenCalledWith(5)
    expect(await screen.findByText('7 words today')).toBeInTheDocument()
    expect(screen.getByText('Goal of 5 reached.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change goal' })).toHaveFocus()
  })

  it.each([['0'], ['201'], ['2.5'], ['']])(
    'refuses %j as a goal without asking the server',
    async (typed) => {
      getProgress.mockResolvedValue(progress())
      const user = userEvent.setup()
      render(<GoalPanel />)

      await user.click(await screen.findByRole('button', { name: 'Change goal' }))
      const input = screen.getByRole('spinbutton', { name: 'Words to review each day' })
      await user.clear(input)
      if (typed) await user.type(input, typed)
      await user.click(screen.getByRole('button', { name: 'Save' }))

      expect(screen.getByRole('alert')).toHaveTextContent('Choose a whole number from 1 to 200.')
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(setGoal).not.toHaveBeenCalled()
    },
  )

  it('says why the goal was not saved, and keeps the form open', async () => {
    getProgress.mockResolvedValue(progress())
    setGoal.mockRejectedValue(new ApiError(0, 'Cannot reach the server.'))
    const user = userEvent.setup()
    render(<GoalPanel />)

    await user.click(await screen.findByRole('button', { name: 'Change goal' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  })

  it('closes the form on Cancel or Escape without saving', async () => {
    getProgress.mockResolvedValue(progress())
    const user = userEvent.setup()
    render(<GoalPanel />)

    await user.click(await screen.findByRole('button', { name: 'Change goal' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Change goal' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(setGoal).not.toHaveBeenCalled()
  })

  it('says quietly that the goal did not load, and loads it again on request', async () => {
    getProgress.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    getProgress.mockResolvedValueOnce(progress())
    const user = userEvent.setup()
    render(<GoalPanel />)

    expect(await screen.findByText('Your daily goal did not load.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('7 of 10 words')).toBeInTheDocument()
  })
})
