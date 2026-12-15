import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/http.ts'
import { ReminderItem } from './ReminderItem.tsx'
import {
  browserEnvironment,
  readReminderState,
  type PushEnvironment,
  turnOffReminders,
  turnOnReminders,
} from './reminders.ts'

vi.mock('./reminders.ts', () => ({
  browserEnvironment: vi.fn(),
  readReminderState: vi.fn(),
  turnOnReminders: vi.fn(),
  turnOffReminders: vi.fn(),
}))

const production = { production: true } as PushEnvironment

describe('ReminderItem', () => {
  beforeEach(() => {
    vi.mocked(browserEnvironment).mockReturnValue(production)
    vi.mocked(readReminderState).mockReset()
    vi.mocked(turnOnReminders).mockReset()
    vi.mocked(turnOffReminders).mockReset()
  })

  /** The item, once it has found out where reminders stand. */
  async function item() {
    render(<ReminderItem />)
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Review reminders' })
    await waitFor(() => expect(toggle).not.toHaveAccessibleDescription('Checking…'))
    return toggle
  }

  it('turns reminders on', async () => {
    const user = userEvent.setup()
    vi.mocked(readReminderState).mockResolvedValue('off')
    vi.mocked(turnOnReminders).mockResolvedValue('on')
    const toggle = await item()
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAccessibleDescription('A nudge when words are due')

    await user.click(toggle)
    expect(turnOnReminders).toHaveBeenCalledWith(production)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(toggle).toHaveAccessibleDescription('On: a nudge when words are due, never at night')
  })

  it('turns reminders off', async () => {
    const user = userEvent.setup()
    vi.mocked(readReminderState).mockResolvedValue('on')
    vi.mocked(turnOffReminders).mockResolvedValue('off')
    const toggle = await item()
    expect(toggle).toHaveAttribute('aria-checked', 'true')

    await user.click(toggle)
    expect(turnOffReminders).toHaveBeenCalledWith(production)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
  })

  it.each([
    [
      'unsupported',
      /This browser can’t show reminders\. On iPhone, add Inkling to your Home Screen first\./,
    ],
    ['blocked', /Notifications are blocked for this site/],
    ['not-set-up', /Not set up on this server yet/],
    ['no-worker', /Not ready yet\. Reload the page and try again\./],
  ] as const)('explains and cannot be switched when %s', async (state, explanation) => {
    const user = userEvent.setup()
    vi.mocked(readReminderState).mockResolvedValue(state)
    const toggle = await item()
    expect(toggle).toHaveAccessibleDescription(explanation)
    expect(toggle).toHaveAttribute('aria-disabled', 'true')

    await user.click(toggle)
    expect(turnOnReminders).not.toHaveBeenCalled()
  })

  it('says that a development build has no reminders', async () => {
    vi.mocked(browserEnvironment).mockReturnValue({ production: false } as PushEnvironment)
    vi.mocked(readReminderState).mockResolvedValue('no-worker')
    const toggle = await item()
    expect(toggle).toHaveAccessibleDescription(
      'Only in a production build (npm run build), not in npm run dev',
    )
  })

  it('asks again after the permission question was dismissed', async () => {
    const user = userEvent.setup()
    vi.mocked(readReminderState).mockResolvedValue('off')
    vi.mocked(turnOnReminders).mockResolvedValue('dismissed')
    const toggle = await item()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAccessibleDescription('Allow notifications when your browser asks')
    expect(toggle).not.toHaveAttribute('aria-disabled', 'true')
  })

  it("shows the server's message when turning on fails", async () => {
    const user = userEvent.setup()
    vi.mocked(readReminderState).mockResolvedValue('off')
    vi.mocked(turnOnReminders).mockRejectedValue(
      new ApiError(0, 'Cannot reach the server. Check your connection and try again.'),
    )
    const toggle = await item()

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(toggle).toHaveAccessibleDescription(
      'Cannot reach the server. Check your connection and try again.',
    )
  })
})
