import { type PushSubscriptionInput, remindersApi } from '../api/reminders.ts'

/**
 * Review reminders, browser side: asking for permission, subscribing through the service
 * worker's PushManager with the server's VAPID key, and telling the server (api/reminders.ts).
 * The server then sends a push message when words are due; the worker shows it (src/sw/sw.ts).
 *
 * - `unsupported`: the browser cannot get push messages here (Safari on iPhone only can in an
 *   app added to the Home Screen).
 * - `no-worker`: there is no service worker to receive them: always in `npm run dev`, which
 *   never registers one, and briefly in a production build before it has registered.
 * - `not-set-up`: the server has no VAPID keys.
 * - `blocked`: the person said no to notifications for this site; only the browser's site
 *   settings can undo that.
 * - `dismissed`: the permission question was closed without an answer (it can be asked again).
 * - `off` and `on`: whether this browser is subscribed.
 */
export type ReminderState =
  'unsupported' | 'no-worker' | 'not-set-up' | 'blocked' | 'dismissed' | 'off' | 'on'

/** What the reminders need from the browser; the tests give a stand-in. */
export interface PushEnvironment {
  /** True in a production build, the only kind that registers the service worker. */
  production: boolean
  /** True when the browser has service workers, PushManager and notifications. */
  supported: boolean
  /** The service worker's registration, or undefined when there is none. */
  registration: () => Promise<ServiceWorkerRegistration | undefined>
  notification: Pick<typeof Notification, 'permission' | 'requestPermission'> | null
}

/** This browser. */
export function browserEnvironment(): PushEnvironment {
  const supported =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof window !== 'undefined' &&
    'PushManager' in window &&
    'Notification' in window
  return {
    production: import.meta.env.PROD,
    supported,
    registration: () => navigator.serviceWorker.getRegistration(),
    notification: supported ? Notification : null,
  }
}

/** Whether reminders are on in this browser, or why they cannot be. */
export async function readReminderState(env: PushEnvironment): Promise<ReminderState> {
  const ready = await pushManagerOf(env)
  if (typeof ready === 'string') return ready
  const { publicKey } = await remindersApi.key()
  if (!publicKey) return 'not-set-up'
  if (env.notification?.permission === 'denied') return 'blocked'

  const subscription = await ready.getSubscription()
  if (!subscription || env.notification?.permission !== 'granted') return 'off'
  // Tell the server again: it may have lost the subscription, or someone else may have signed
  // in on this browser since, whose reminders these now are. Nothing to show if it fails.
  void remindersApi.subscribe(toInput(subscription)).catch(() => {})
  return 'on'
}

/**
 * Turns reminders on: asks for permission if needed, subscribes this browser and tells the
 * server. Answers the new state; rejects with an `ApiError` when the server refuses, after
 * undoing the browser's subscription so the two agree.
 */
export async function turnOnReminders(env: PushEnvironment): Promise<ReminderState> {
  const ready = await pushManagerOf(env)
  if (typeof ready === 'string') return ready
  const { publicKey } = await remindersApi.key()
  if (!publicKey) return 'not-set-up'

  let permission = env.notification?.permission ?? 'denied'
  if (permission === 'default')
    permission = (await env.notification?.requestPermission()) ?? 'denied'
  if (permission === 'denied') return 'blocked'
  if (permission !== 'granted') return 'dismissed'

  const serverKey = base64UrlToBytes(publicKey)
  let subscription = await ready.getSubscription()
  // Made with another key (the server's keys were replaced): push services would refuse
  // messages signed with the new one, so start again.
  if (subscription && !sameKey(subscription.options.applicationServerKey, serverKey)) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await ready.subscribe({
    // Every message shows a notification: browsers insist on it.
    userVisibleOnly: true,
    applicationServerKey: serverKey,
  })

  try {
    await remindersApi.subscribe(toInput(subscription))
  } catch (error) {
    await subscription.unsubscribe().catch(() => false)
    throw error
  }
  return 'on'
}

/**
 * Turns reminders off: the server forgets this browser, and the browser unsubscribes. If the
 * server cannot be reached the browser unsubscribes anyway; the push service then tells the
 * server the subscription is gone the next time it tries to send a reminder.
 */
export async function turnOffReminders(env: PushEnvironment): Promise<ReminderState> {
  const ready = await pushManagerOf(env)
  if (typeof ready === 'string') return ready
  const subscription = await ready.getSubscription()
  if (subscription) {
    await remindersApi.unsubscribe(subscription.endpoint).catch(() => {})
    await subscription.unsubscribe()
  }
  return 'off'
}

/** The PushManager of the service worker, or why there is none. */
async function pushManagerOf(env: PushEnvironment): Promise<PushManager | ReminderState> {
  if (!env.supported) return 'unsupported'
  if (!env.production) return 'no-worker'
  const registration = await env.registration()
  return registration?.pushManager ?? 'no-worker'
}

/** The subscription as the server keeps it: the endpoint and the keys, nothing else. */
function toInput(subscription: PushSubscription): PushSubscriptionInput {
  const { endpoint, keys } = subscription.toJSON()
  return {
    endpoint: endpoint ?? subscription.endpoint,
    keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' },
  }
}

/** True when the subscription was made with `key`, or when the browser does not say. */
function sameKey(used: ArrayBuffer | null, key: Uint8Array): boolean {
  if (!used) return true
  const bytes = new Uint8Array(used)
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index])
}

/** Bytes from base64url text, the form VAPID keys are written in. */
export function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0))
}
