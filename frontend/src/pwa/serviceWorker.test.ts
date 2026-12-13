import { describe, expect, it, vi } from 'vitest'
import { createUpdates } from './serviceWorker.ts'

/** A stand-in for a service worker: it can change state and records the messages it gets. */
class FakeWorker extends EventTarget {
  state: ServiceWorkerState = 'installing'
  postMessage = vi.fn()

  becomes(state: ServiceWorkerState) {
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
}

/** A stand-in for the worker's registration; `installing` is a new version being installed. */
class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null
  installing: FakeWorker | null = null
  update = vi.fn()

  /** A new version is found, as the browser does when sw.js has changed. */
  findUpdate(): FakeWorker {
    const worker = new FakeWorker()
    this.installing = worker
    this.dispatchEvent(new Event('updatefound'))
    return worker
  }
}

/**
 * A page whose `navigator.serviceWorker` has `controller` in charge (null: none yet), following
 * a registration where `waiting` is already installed.
 */
function setUp({ controller = {} as object | null, waiting = null as FakeWorker | null } = {}) {
  const container = Object.assign(new EventTarget(), { controller })
  const registration = new FakeRegistration()
  registration.waiting = waiting
  const reload = vi.fn()
  const updates = createUpdates(container as unknown as ServiceWorkerContainer, reload)
  updates.follow(registration as unknown as ServiceWorkerRegistration)
  return { container, registration, reload, updates }
}

describe('createUpdates', () => {
  it('offers a new version once it has installed while an older one is in charge', () => {
    const { registration, updates } = setUp()
    const heard = vi.fn()
    updates.subscribe(heard)

    const worker = registration.findUpdate()
    expect(updates.waiting()).toBeNull()

    worker.becomes('installed')
    expect(updates.waiting()).toBe(worker)
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('offers a version that was already waiting when the page opened', () => {
    const worker = new FakeWorker()
    const { updates } = setUp({ waiting: worker })
    expect(updates.waiting()).toBe(worker)
  })

  it('offers nothing on the very first install, when no worker was in charge', () => {
    const { registration, updates } = setUp({ controller: null })
    registration.findUpdate().becomes('installed')
    expect(updates.waiting()).toBeNull()
  })

  it('tells the waiting version to take over, and reloads once it has', () => {
    const worker = new FakeWorker()
    const { container, reload, updates } = setUp({ waiting: worker })

    updates.apply()
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(reload).not.toHaveBeenCalled()

    container.dispatchEvent(new Event('controllerchange'))
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does nothing when asked to update with no new version', () => {
    const { container, reload, updates } = setUp()
    expect(() => updates.apply()).not.toThrow()
    container.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()
  })
})
