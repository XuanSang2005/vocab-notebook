import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from './OfflineBanner.tsx'

/** Makes the browser report the connection as `online`, and tells the page, as it would. */
function goOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online)
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'))
  })
}

describe('OfflineBanner', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('says nothing while online', () => {
    render(<OfflineBanner />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('says the device is offline, and goes away once it is back online', () => {
    render(<OfflineBanner />)

    goOnline(false)
    expect(screen.getByRole('status')).toHaveTextContent(/you’re offline/i)

    goOnline(true)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows at once on a page opened offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    render(<OfflineBanner />)
    expect(screen.getByRole('status')).toHaveTextContent(/you’re offline/i)
  })
})
