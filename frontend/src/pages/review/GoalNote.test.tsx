import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { progressApi } from '../../api/progress.ts'
import type { Progress } from '../../types/progress.ts'
import { GoalNote } from './GoalNote.tsx'

vi.mock('../../api/progress.ts', () => ({ progressApi: { get: vi.fn() } }))
const getProgress = vi.mocked(progressApi.get)

const progress = (fields: Partial<Progress>): Progress => ({
  goal: 10,
  reviewedToday: 0,
  todayDone: false,
  streak: 0,
  bestStreak: 0,
  days: [],
  ...fields,
})

beforeEach(() => {
  getProgress.mockReset()
})

describe('GoalNote', () => {
  it('tells how far today is from the goal, and the streak', async () => {
    getProgress.mockResolvedValue(progress({ reviewedToday: 6, streak: 3 }))
    render(<GoalNote />)
    expect(
      await screen.findByText('6 of 10 words today, 4 to go. 3 days in a row.'),
    ).toBeInTheDocument()
  })

  it('celebrates quietly once the goal is reached', async () => {
    getProgress.mockResolvedValue(progress({ reviewedToday: 12, todayDone: true, streak: 1 }))
    render(<GoalNote />)
    expect(
      await screen.findByText('Daily goal reached: 12 words today. 1 day in a row.'),
    ).toBeInTheDocument()
  })

  it('shows nothing when the progress does not load', async () => {
    const failed = Promise.reject(new ApiError(0, 'Cannot reach the server.'))
    getProgress.mockReturnValue(failed)
    const view = render(<GoalNote />)
    await failed.catch(() => {})
    expect(view.container).toBeEmptyDOMElement()
  })
})
