import { addDays, dayKeyIn, daysBetween, daysEndingAt, weekStartOf } from './calendar'
import { harderFirst, isHard, streaksOf, type WordRecord } from './progress.rules'

describe('calendar days', () => {
  it("names a moment's day in the time zone asked for", () => {
    const lateEvening = new Date('2026-03-09T23:30:00Z')
    expect(dayKeyIn('UTC')(lateEvening)).toBe('2026-03-09')
    expect(dayKeyIn('Asia/Ho_Chi_Minh')(lateEvening)).toBe('2026-03-10')
    expect(dayKeyIn('America/New_York')(new Date('2026-03-10T03:00:00Z'))).toBe('2026-03-09')
  })

  it("uses the server's local day when no time zone is given", () => {
    expect(dayKeyIn(undefined)(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
    expect(dayKeyIn(undefined)(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it('moves by days across months, years and leap days', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-10', 0)).toBe('2026-03-10')
  })

  it('finds the Monday of a week', () => {
    expect(weekStartOf('2026-03-09')).toBe('2026-03-09') // a Monday
    expect(weekStartOf('2026-03-11')).toBe('2026-03-09')
    expect(weekStartOf('2026-03-15')).toBe('2026-03-09') // a Sunday
    expect(weekStartOf('2026-01-01')).toBe('2025-12-29')
  })

  it('lists days in a row, oldest first', () => {
    expect(daysEndingAt('2026-03-02', 3)).toEqual(['2026-02-28', '2026-03-01', '2026-03-02'])
    expect(daysBetween('2026-02-27', '2026-03-01')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ])
    expect(daysBetween('2026-03-02', '2026-03-01')).toEqual([])
  })
})

describe('streaksOf', () => {
  const today = '2026-03-10'
  const days = (...keys: string[]) => new Set(keys)

  it('is zero with no days done', () => {
    expect(streaksOf(days(), today)).toEqual({ streak: 0, bestStreak: 0 })
  })

  it('counts the days in a row up to today', () => {
    expect(streaksOf(days('2026-03-08', '2026-03-09', '2026-03-10'), today)).toEqual({
      streak: 3,
      bestStreak: 3,
    })
  })

  it('is not broken while today is not done yet: it counts up to yesterday', () => {
    expect(streaksOf(days('2026-03-08', '2026-03-09'), today)).toEqual({
      streak: 2,
      bestStreak: 2,
    })
  })

  it('is broken by a missed day before yesterday', () => {
    expect(streaksOf(days('2026-03-07', '2026-03-08'), today).streak).toBe(0)
    expect(streaksOf(days('2026-03-07', '2026-03-10'), today).streak).toBe(1)
  })

  it('remembers the longest run, across months', () => {
    const done = days('2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02', '2026-03-09')
    expect(streaksOf(done, today)).toEqual({ streak: 1, bestStreak: 4 })
  })

  it('ignores days after today', () => {
    expect(streaksOf(days('2026-03-11', '2026-03-12'), today)).toEqual({
      streak: 0,
      bestStreak: 0,
    })
  })
})

describe('the hardest words', () => {
  const record = (lapses: number, answers: number, correct: number): WordRecord => ({
    lapses,
    answers,
    correct,
  })

  it('counts a word as hard after a lapse or a wrong answer only', () => {
    expect(isHard(record(0, 0, 0))).toBe(false)
    expect(isHard(record(0, 5, 5))).toBe(false)
    expect(isHard(record(0, 5, 4))).toBe(true)
    expect(isHard(record(1, 5, 5))).toBe(true)
  })

  it('puts the most lapses first, then the lowest share right, then the most wrong', () => {
    const lapsed = record(2, 10, 9)
    const halfRight = record(0, 4, 2)
    const oftenWrong = record(0, 8, 4)
    const mostlyRight = record(0, 10, 9)
    const sorted = [mostlyRight, halfRight, oftenWrong, lapsed].sort(harderFirst)
    expect(sorted).toEqual([lapsed, oftenWrong, halfRight, mostlyRight])
  })
})
