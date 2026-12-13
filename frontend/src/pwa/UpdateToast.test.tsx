import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyUpdate, useUpdateReady } from './serviceWorker.ts'
import { UpdateToast } from './UpdateToast.tsx'

vi.mock('./serviceWorker.ts', () => ({ useUpdateReady: vi.fn(), applyUpdate: vi.fn() }))

describe('UpdateToast', () => {
  beforeEach(() => {
    vi.mocked(useUpdateReady).mockReturnValue(true)
  })

  it('stays hidden until a new version is ready', () => {
    vi.mocked(useUpdateReady).mockReturnValue(false)
    render(<UpdateToast />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('offers to reload into the new version', async () => {
    const user = userEvent.setup()
    render(<UpdateToast />)

    expect(screen.getByRole('status')).toHaveTextContent('A new version is ready')
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(applyUpdate).toHaveBeenCalledTimes(1)
  })

  it('can be put off until later', async () => {
    const user = userEvent.setup()
    render(<UpdateToast />)

    await user.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(applyUpdate).not.toHaveBeenCalled()
  })
})
