/**
 * The rules of review reminders that need no database: whether to send someone a reminder
 * now, and what it says. The scheduler (reminders.service.ts) gathers the facts and asks.
 *
 * FSRS only works if the learner comes back when words are due, but a reminder that nags is
 * soon switched off. So a reminder goes out only when there is something to do, never at
 * night, never to someone who is reviewing anyway, and never twice about the same pile.
 */

/** How often reminders are sent, and when not. */
export const REMINDER_SETTINGS = {
  /** How often the scheduler looks for people to remind, in minutes. */
  checkEveryMinutes: 15,
  /** At least this long between two reminders to the same person, in hours. */
  minHoursBetween: 5,
  /**
   * Nobody is reminded from this hour until `quietUntilHour`, in the server's local time
   * (the same clock that decides what "today" is in GET /api/reviews/summary).
   */
  quietFromHour: 22,
  quietUntilHour: 8,
  /** Someone who answered a question this recently (in minutes) is around already. */
  recentReviewMinutes: 60,
  /** About how long one word takes in a review, in seconds, for "about 3 minutes". */
  secondsPerWord: 20,
} as const

export type ReminderSettings = { [K in keyof typeof REMINDER_SETTINGS]: number }

/** Where the notification takes the learner when they tap it. */
export const REVIEW_URL = '/app/review'

/** The last reminder someone was sent: when, and how many words were due then. */
export interface LastReminder {
  at: Date
  dueNow: number
}

/** What `shouldRemind` needs to know about one person. */
export interface ReminderFacts {
  now: Date
  /** How many of their words are due now (reviewed before, and due at or before `now`). */
  dueNow: number
  /** The last reminder they were sent, on any device; null when never. */
  lastReminder: LastReminder | null
  /** When they last answered a review question; null when never (or long ago). */
  lastReviewAt: Date | null
}

/** True from `quietFromHour` until `quietUntilHour` in the server's local time. */
export function isQuietTime(now: Date, settings: ReminderSettings = REMINDER_SETTINGS): boolean {
  const hour = now.getHours()
  const { quietFromHour: from, quietUntilHour: until } = settings
  // A quiet time like 22:00 to 08:00 crosses midnight; one like 01:00 to 06:00 does not.
  return from > until ? hour >= from || hour < until : hour >= from && hour < until
}

/**
 * True when this person should get a reminder now. They must have words due, it must not be
 * night, and they must not have reviewed in the last hour. After a reminder, the next one
 * waits at least `minHoursBetween` hours, and then only comes if something changed: they
 * reviewed since (so the reminder worked, and here is the next round), or more words came due.
 * A reminder that was ignored is not repeated about the same words.
 */
export function shouldRemind(
  { now, dueNow, lastReminder, lastReviewAt }: ReminderFacts,
  settings: ReminderSettings = REMINDER_SETTINGS,
): boolean {
  if (dueNow <= 0 || isQuietTime(now, settings)) return false

  const minutesSinceReview = lastReviewAt ? (now.getTime() - lastReviewAt.getTime()) / 60_000 : null
  if (minutesSinceReview !== null && minutesSinceReview < settings.recentReviewMinutes) return false

  if (!lastReminder) return true
  const hoursSinceReminder = (now.getTime() - lastReminder.at.getTime()) / 3_600_000
  if (hoursSinceReminder < settings.minHoursBetween) return false

  const reviewedSince = lastReviewAt !== null && lastReviewAt > lastReminder.at
  return reviewedSince || dueNow > lastReminder.dueNow
}

/** About how many minutes `words` take to review, rounded up, at least 1. */
export function estimateMinutes(
  words: number,
  settings: ReminderSettings = REMINDER_SETTINGS,
): number {
  return Math.max(1, Math.ceil((words * settings.secondsPerWord) / 60))
}

/** What a reminder shows, and where it leads. Sent to the service worker as JSON. */
export interface ReminderMessage {
  title: string
  body: string
  url: string
}

/** The reminder for `dueNow` words: "8 words are waiting — about 3 minutes". */
export function reminderMessage(
  dueNow: number,
  settings: ReminderSettings = REMINDER_SETTINGS,
): ReminderMessage {
  const words = dueNow === 1 ? '1 word is waiting' : `${dueNow} words are waiting`
  return {
    title: 'Time to review',
    body: `${words} — about ${duration(estimateMinutes(dueNow, settings))}`,
    url: REVIEW_URL,
  }
}

/** "a minute", "3 minutes", "an hour", "2 hours". */
function duration(minutes: number): string {
  if (minutes < 60) return minutes === 1 ? 'a minute' : `${minutes} minutes`
  const hours = Math.round(minutes / 60)
  return hours === 1 ? 'an hour' : `${hours} hours`
}

/**
 * The push services of the browsers that support Web Push: Chrome and other Chromium browsers
 * (Google's FCM), Firefox (Mozilla), Edge on Windows (WNS) and Safari (Apple). A host matches
 * when it is one of these or ends in "." followed by one of them.
 */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
]

/**
 * Whether `url` is the address of a known browser push service. The server sends a request to
 * the stored address of every subscription, so only these are accepted: any other address would
 * let a signed-in person make the server call a site of their choosing.
 */
export function isPushServiceUrl(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' || parsed.port !== '') return false
  const host = parsed.hostname.toLowerCase()
  return PUSH_SERVICE_HOSTS.some((known) => host === known || host.endsWith(`.${known}`))
}

/** Limits of what the reminders API accepts. */
export const REMINDER_LIMITS = {
  /** Push service addresses are a few hundred characters long. */
  endpointMax: 1000,
  /** An uncompressed P-256 public key is 87 characters in base64url. */
  p256dhMax: 200,
  /** A 16-byte secret is 22 characters in base64url. */
  authMax: 100,
} as const

/** The messages of the reminders API. */
export const REMINDER_MESSAGES = {
  notSetUp: 'Reminders are not set up on this server.',
  endpointNotUrl: 'The subscription needs the push service address (endpoint), an https URL.',
  endpointNotPushService: "The push service address is not one of the browsers' push services.",
  endpointTooLong: `The push service address may be at most ${REMINDER_LIMITS.endpointMax} characters.`,
  keysMissing: 'The subscription needs its keys (keys.p256dh and keys.auth).',
  keyTooLong: 'A subscription key is too long.',
}
