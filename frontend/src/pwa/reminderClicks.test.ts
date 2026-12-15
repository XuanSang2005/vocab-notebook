import { describe, expect, it, vi } from 'vitest'
import { followReminderClicks } from './reminderClicks.ts'

/** A stand-in for `navigator.serviceWorker`: it can deliver a message from the worker. */
class FakeContainer extends EventTarget {
  deliver(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}

describe('followReminderClicks', () => {
  it('goes to the page a tapped reminder names, without reloading', () => {
    window.history.replaceState(null, '', '/app/topics/1')
    const container = new FakeContainer()
    const popped = vi.fn()
    window.addEventListener('popstate', popped)
    followReminderClicks(container)

    container.deliver({ type: 'OPEN_PAGE', url: '/app/review' })
    expect(window.location.pathname).toBe('/app/review')
    // The router follows the address when it hears popstate.
    expect(popped).toHaveBeenCalledTimes(1)

    // Already there: nothing more happens.
    container.deliver({ type: 'OPEN_PAGE', url: '/app/review' })
    expect(popped).toHaveBeenCalledTimes(1)
    window.removeEventListener('popstate', popped)
  })

  it('ignores other messages and addresses outside the app', () => {
    window.history.replaceState(null, '', '/app')
    const container = new FakeContainer()
    followReminderClicks(container)

    container.deliver({ type: 'SKIP_WAITING' })
    container.deliver({ type: 'OPEN_PAGE', url: '//evil.example/app' })
    container.deliver({ type: 'OPEN_PAGE', url: 'https://evil.example/app' })
    container.deliver({ type: 'OPEN_PAGE', url: 42 })
    container.deliver(null)
    expect(window.location.pathname).toBe('/app')
  })
})
