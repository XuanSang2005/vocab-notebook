import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { InstallAppItem } from './InstallAppItem.tsx'
import { listenForInstallPrompt } from './installPrompt.ts'

/** What Chrome sends when the app can be installed; `prompt` shows its install dialog. */
function offerInstall() {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(async () => {}),
  })
  act(() => {
    window.dispatchEvent(event)
  })
  return event
}

describe('InstallAppItem', () => {
  beforeAll(() => {
    listenForInstallPrompt()
  })

  it('is not there when the browser does not offer to install the app', () => {
    render(<InstallAppItem onChosen={vi.fn()} />)
    expect(screen.queryByRole('menuitem', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it("keeps the browser's offer and makes it when chosen", async () => {
    const user = userEvent.setup()
    const onChosen = vi.fn()
    render(<InstallAppItem onChosen={onChosen} />)

    const offer = offerInstall()
    // The browser's own banner is held back: the offer waits in the menu.
    expect(offer.defaultPrevented).toBe(true)

    await user.click(screen.getByRole('menuitem', { name: 'Install app' }))
    expect(offer.prompt).toHaveBeenCalledTimes(1)
    expect(onChosen).toHaveBeenCalledTimes(1)
    // An offer can be made only once.
    expect(screen.queryByRole('menuitem', { name: 'Install app' })).not.toBeInTheDocument()
  })

  it('goes away once the app is installed', () => {
    render(<InstallAppItem onChosen={vi.fn()} />)
    offerInstall()
    expect(screen.getByRole('menuitem', { name: 'Install app' })).toBeInTheDocument()

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(screen.queryByRole('menuitem', { name: 'Install app' })).not.toBeInTheDocument()
  })
})
