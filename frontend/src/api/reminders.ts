import { request } from './http.ts'

/** A browser's push subscription as the server keeps it (from `PushSubscription.toJSON()`). */
export interface PushSubscriptionInput {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/** The review reminders (Web Push) API. Every function rejects with an `ApiError`. */
export const remindersApi = {
  /** The server's VAPID public key to subscribe with; null when reminders are not set up. */
  key: () => request<{ publicKey: string | null }>('/api/reminders/key'),

  /** Turns reminders on for this browser. Rejects with status 503 when they are not set up. */
  subscribe: (subscription: PushSubscriptionInput) =>
    request<void>('/api/reminders/subscription', {
      method: 'PUT',
      body: JSON.stringify(subscription),
    }),

  /** Turns reminders off for this browser. */
  unsubscribe: (endpoint: string) =>
    request<void>('/api/reminders/subscription', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
}
