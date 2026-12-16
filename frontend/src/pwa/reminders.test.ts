import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/http.ts'
import { remindersApi } from '../api/reminders.ts'
import {
  base64UrlToBytes,
  readReminderState,
  type PushEnvironment,
  turnOffReminders,
  turnOnReminders,
} from './reminders.ts'

vi.mock('../api/reminders.ts', () => ({
  remindersApi: { key: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() },
}))

/** The server's key: 65 bytes, as base64url. */
const SERVER_KEY = 'B' + 'A'.repeat(86)

/** A stand-in for a browser subscription. */
class FakeSubscription {
  unsubscribe = vi.fn(async () => true)
  readonly endpoint: string
  readonly options: { applicationServerKey: ArrayBuffer | null }

  constructor(endpoint: string, options: { applicationServerKey: ArrayBuffer | null }) {
    this.endpoint = endpoint
    this.options = options
  }

  toJSON() {
    return {
      endpoint: this.endpoint,
      expirationTime: null,
      keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
    }
  }
}

/** A browser that can do push, in a production build, with `permission` so far. */
function environment(permission: NotificationPermission = 'default') {
  let current: FakeSubscription | null = null
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async (options: { applicationServerKey: Uint8Array }) => {
      current = new FakeSubscription('https://push.example/new', {
        applicationServerKey: options.applicationServerKey.slice().buffer,
      })
      return current
    }),
  }
  const notification = {
    permission,
    requestPermission: vi.fn(async () => notification.permission),
  }
  const env: PushEnvironment = {
    production: true,
    supported: true,
    registration: async () => ({ pushManager }) as unknown as ServiceWorkerRegistration,
    notification,
  }
  return {
    env,
    pushManager,
    notification,
    get current() {
      return current
    },
    set current(subscription: FakeSubscription | null) {
      current = subscription
    },
  }
}

describe('review reminders in the browser', () => {
  beforeEach(() => {
    vi.mocked(remindersApi.key).mockReset().mockResolvedValue({ publicKey: SERVER_KEY })
    vi.mocked(remindersApi.subscribe).mockReset().mockResolvedValue(undefined)
    vi.mocked(remindersApi.unsubscribe).mockReset().mockResolvedValue(undefined)
  })

  it('turns base64url text into bytes', () => {
    expect([...base64UrlToBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239])
    expect(base64UrlToBytes(SERVER_KEY)).toHaveLength(65)
  })

  describe('readReminderState', () => {
    it('is unsupported in a browser without push', async () => {
      const { env } = environment()
      expect(await readReminderState({ ...env, supported: false })).toBe('unsupported')
    })

    it('needs a production build, where the service worker runs', async () => {
      const { env } = environment()
      expect(await readReminderState({ ...env, production: false })).toBe('no-worker')
      expect(await readReminderState({ ...env, registration: async () => undefined })).toBe(
        'no-worker',
      )
      expect(remindersApi.key).not.toHaveBeenCalled()
    })

    it('says when the server has no keys', async () => {
      vi.mocked(remindersApi.key).mockResolvedValue({ publicKey: null })
      expect(await readReminderState(environment().env)).toBe('not-set-up')
    })

    it('says when notifications are blocked for the site', async () => {
      expect(await readReminderState(environment('denied').env)).toBe('blocked')
    })

    it('is off without a subscription, and on with one', async () => {
      const browser = environment('granted')
      expect(await readReminderState(browser.env)).toBe('off')
      browser.current = new FakeSubscription('https://push.example/abc', {
        applicationServerKey: null,
      })
      expect(await readReminderState(browser.env)).toBe('on')
      // The server hears of it again, in case it lost it or someone else signed in here.
      expect(remindersApi.subscribe).toHaveBeenCalledWith({
        endpoint: 'https://push.example/abc',
        keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
      })
    })
  })

  describe('turnOnReminders', () => {
    it('asks for permission, subscribes with the server key and tells the server', async () => {
      const browser = environment('default')
      browser.notification.requestPermission.mockImplementation(async () => {
        browser.notification.permission = 'granted'
        return 'granted'
      })

      expect(await turnOnReminders(browser.env)).toBe('on')
      expect(browser.notification.requestPermission).toHaveBeenCalledTimes(1)
      const options = browser.pushManager.subscribe.mock.calls[0][0] as {
        userVisibleOnly: boolean
        applicationServerKey: Uint8Array
      }
      expect(options.userVisibleOnly).toBe(true)
      expect(options.applicationServerKey).toEqual(base64UrlToBytes(SERVER_KEY))
      // Only the endpoint and the keys go to the server.
      expect(remindersApi.subscribe).toHaveBeenCalledWith({
        endpoint: 'https://push.example/new',
        keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
      })
    })

    it('stops when permission is refused or the question is dismissed', async () => {
      const refused = environment('default')
      refused.notification.requestPermission.mockResolvedValue('denied')
      expect(await turnOnReminders(refused.env)).toBe('blocked')

      const dismissed = environment('default')
      expect(await turnOnReminders(dismissed.env)).toBe('dismissed')
      expect(dismissed.pushManager.subscribe).not.toHaveBeenCalled()
      expect(remindersApi.subscribe).not.toHaveBeenCalled()
    })

    it('replaces a subscription made with an older server key', async () => {
      const browser = environment('granted')
      const old = new FakeSubscription('https://push.example/old', {
        applicationServerKey: new Uint8Array([4, 1, 2]).buffer,
      })
      browser.current = old
      expect(await turnOnReminders(browser.env)).toBe('on')
      expect(old.unsubscribe).toHaveBeenCalled()
      expect(browser.current?.endpoint).toBe('https://push.example/new')
    })

    it('undoes the browser subscription when the server refuses it', async () => {
      const browser = environment('granted')
      vi.mocked(remindersApi.subscribe).mockRejectedValue(new ApiError(503, 'Not set up.'))
      await expect(turnOnReminders(browser.env)).rejects.toThrow('Not set up.')
      expect(browser.current?.unsubscribe).toHaveBeenCalled()
    })
  })

  describe('turnOffReminders', () => {
    it('tells the server, then unsubscribes the browser', async () => {
      const browser = environment('granted')
      const subscription = new FakeSubscription('https://push.example/abc', {
        applicationServerKey: null,
      })
      browser.current = subscription
      expect(await turnOffReminders(browser.env)).toBe('off')
      expect(remindersApi.unsubscribe).toHaveBeenCalledWith('https://push.example/abc')
      expect(subscription.unsubscribe).toHaveBeenCalled()
    })

    it('still unsubscribes the browser when the server cannot be reached', async () => {
      const browser = environment('granted')
      const subscription = new FakeSubscription('https://push.example/abc', {
        applicationServerKey: null,
      })
      browser.current = subscription
      vi.mocked(remindersApi.unsubscribe).mockRejectedValue(new ApiError(0, 'Offline'))
      expect(await turnOffReminders(browser.env)).toBe('off')
      expect(subscription.unsubscribe).toHaveBeenCalled()
    })
  })
})
