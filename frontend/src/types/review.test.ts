import { describe, expect, it } from 'vitest'
import { timeAgo } from './review.ts'

describe('timeAgo', () => {
  const now = Date.parse('2026-03-10T12:00:00Z')
  const ago = (ms: number) => new Date(now - ms).toISOString()
  const MINUTE = 60_000
  const HOUR = 60 * MINUTE
  const DAY = 24 * HOUR

  it.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [MINUTE, '1 min ago'],
    [59 * MINUTE, '59 min ago'],
    [HOUR, '1 hour ago'],
    [23 * HOUR, '23 hours ago'],
    [DAY, 'yesterday'],
    [2 * DAY - 1, 'yesterday'],
    [2 * DAY, '2 days ago'],
    [40 * DAY, '40 days ago'],
  ])('%i ms ago is "%s"', (ms, text) => {
    expect(timeAgo(ago(ms), now)).toBe(text)
  })

  it('says "just now" for a time in the future or one that is not a time', () => {
    expect(timeAgo(ago(-HOUR), now)).toBe('just now')
    expect(timeAgo('soon', now)).toBe('just now')
  })
})
