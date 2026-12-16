import {
  estimateMinutes,
  isPushServiceUrl,
  isQuietTime,
  REMINDER_SETTINGS,
  reminderMessage,
  shouldRemind,
  type ReminderFacts,
} from './reminders.rules'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** 2 p.m. on a Tuesday, in the time zone the tests run in (the server's local time). */
const afternoon = new Date(2026, 2, 10, 14, 0)

/** Someone with words due who has never been reminded and has not reviewed lately. */
function facts(changes: Partial<ReminderFacts> = {}): ReminderFacts {
  return { now: afternoon, dueNow: 8, lastReminder: null, lastReviewAt: null, ...changes }
}

describe('quiet time at night', () => {
  it('is quiet from 22:00 until 08:00 in the server’s local time', () => {
    expect(isQuietTime(new Date(2026, 2, 10, 21, 59))).toBe(false)
    expect(isQuietTime(new Date(2026, 2, 10, 22, 0))).toBe(true)
    expect(isQuietTime(new Date(2026, 2, 11, 0, 30))).toBe(true)
    expect(isQuietTime(new Date(2026, 2, 11, 7, 59))).toBe(true)
    expect(isQuietTime(new Date(2026, 2, 11, 8, 0))).toBe(false)
    expect(isQuietTime(afternoon)).toBe(false)
  })

  it('also works for a quiet time that does not cross midnight', () => {
    const settings = { ...REMINDER_SETTINGS, quietFromHour: 1, quietUntilHour: 6 }
    expect(isQuietTime(new Date(2026, 2, 10, 0, 59), settings)).toBe(false)
    expect(isQuietTime(new Date(2026, 2, 10, 3, 0), settings)).toBe(true)
    expect(isQuietTime(new Date(2026, 2, 10, 6, 0), settings)).toBe(false)
  })
})

describe('shouldRemind', () => {
  it('reminds someone with words due who was never reminded', () => {
    expect(shouldRemind(facts())).toBe(true)
  })

  it('does not remind when nothing is due', () => {
    expect(shouldRemind(facts({ dueNow: 0 }))).toBe(false)
  })

  it('does not remind at night', () => {
    expect(shouldRemind(facts({ now: new Date(2026, 2, 10, 23, 0) }))).toBe(false)
    expect(shouldRemind(facts({ now: new Date(2026, 2, 11, 6, 0) }))).toBe(false)
  })

  it('does not remind someone who reviewed in the last hour: they are around already', () => {
    expect(shouldRemind(facts({ lastReviewAt: new Date(afternoon.getTime() - 30 * MINUTE) }))).toBe(
      false,
    )
    expect(shouldRemind(facts({ lastReviewAt: new Date(afternoon.getTime() - 61 * MINUTE) }))).toBe(
      true,
    )
  })

  it('waits at least five hours after the last reminder', () => {
    const at = (hoursAgo: number) => new Date(afternoon.getTime() - hoursAgo * HOUR)
    // More words came due since, but the last reminder was too recent.
    expect(shouldRemind(facts({ dueNow: 20, lastReminder: { at: at(4.9), dueNow: 8 } }))).toBe(
      false,
    )
    expect(shouldRemind(facts({ dueNow: 20, lastReminder: { at: at(5), dueNow: 8 } }))).toBe(true)
  })

  it('does not remind again about the same pile of words that was ignored', () => {
    const lastReminder = { at: new Date(afternoon.getTime() - 12 * HOUR), dueNow: 8 }
    expect(shouldRemind(facts({ dueNow: 8, lastReminder }))).toBe(false)
    // Fewer than then (some words were deleted) is not more.
    expect(shouldRemind(facts({ dueNow: 5, lastReminder }))).toBe(false)
  })

  it('reminds again once more words have come due', () => {
    const lastReminder = { at: new Date(afternoon.getTime() - 6 * HOUR), dueNow: 8 }
    expect(shouldRemind(facts({ dueNow: 9, lastReminder }))).toBe(true)
  })

  it('reminds again once they have reviewed since the last reminder and words are due again', () => {
    const lastReminder = { at: new Date(afternoon.getTime() - 6 * HOUR), dueNow: 8 }
    const reviewedSince = new Date(afternoon.getTime() - 3 * HOUR)
    expect(shouldRemind(facts({ dueNow: 3, lastReminder, lastReviewAt: reviewedSince }))).toBe(true)
    const reviewedBefore = new Date(afternoon.getTime() - 7 * HOUR)
    expect(shouldRemind(facts({ dueNow: 3, lastReminder, lastReviewAt: reviewedBefore }))).toBe(
      false,
    )
  })
})

describe('the reminder text', () => {
  it('estimates about 20 seconds a word, rounded up to whole minutes', () => {
    expect(estimateMinutes(1)).toBe(1)
    expect(estimateMinutes(3)).toBe(1)
    expect(estimateMinutes(4)).toBe(2)
    expect(estimateMinutes(8)).toBe(3)
    expect(estimateMinutes(30)).toBe(10)
  })

  it('says how many words are waiting and about how long they take', () => {
    expect(reminderMessage(8)).toEqual({
      title: 'Time to review',
      body: '8 words are waiting — about 3 minutes',
      url: '/app/review',
    })
  })

  it('speaks of one word and one minute in the singular', () => {
    expect(reminderMessage(1).body).toBe('1 word is waiting — about a minute')
  })

  it('speaks of hours for a long pile', () => {
    expect(reminderMessage(180).body).toBe('180 words are waiting — about an hour')
    expect(reminderMessage(400).body).toBe('400 words are waiting — about 2 hours')
  })
})

describe('isPushServiceUrl', () => {
  it("accepts the browsers' push services", () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
      'https://web.push.apple.com/QGsd-abc',
    ]) {
      expect(isPushServiceUrl(url), url).toBe(true)
    }
  })

  it('refuses any other address, look-alikes included', () => {
    for (const url of [
      'https://evil.example/abc',
      'https://fcm.googleapis.com.evil.example/abc',
      'https://evilfcm.googleapis.com/abc',
      'https://notify.windows.com.evil.example/abc',
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com:8443/fcm/send/abc',
      'not a url',
    ]) {
      expect(isPushServiceUrl(url), url).toBe(false)
    }
  })
})
