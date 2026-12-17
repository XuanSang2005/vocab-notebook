import { describe, expect, it } from 'vitest'
import { calendarSummary, heatLevel, percentRight, troubleOf, weeksOf } from './stats.ts'

describe('statistics helpers', () => {
  it('gives the share of right answers as a whole percentage', () => {
    expect(percentRight({ answers: 0, correct: 0 })).toBeNull()
    expect(percentRight({ answers: 3, correct: 2 })).toBe(67)
    expect(percentRight({ answers: 4, correct: 4 })).toBe(100)
  })

  it('shades a day by how close it comes to the busiest day', () => {
    expect(heatLevel(0, 20)).toBe(0)
    expect(heatLevel(1, 20)).toBe(1)
    expect(heatLevel(5, 20)).toBe(1)
    expect(heatLevel(6, 20)).toBe(2)
    expect(heatLevel(15, 20)).toBe(3)
    expect(heatLevel(20, 20)).toBe(4)
    expect(heatLevel(3, 0)).toBe(0)
  })

  it('sums up the calendar in a sentence', () => {
    expect(calendarSummary([{ date: '2026-03-09', reviewed: 0, answers: 0 }])).toBe(
      'No reviews in the last 12 weeks.',
    )
    expect(
      calendarSummary([
        { date: '2026-03-08', reviewed: 4, answers: 6 },
        { date: '2026-03-09', reviewed: 0, answers: 0 },
        { date: '2026-03-10', reviewed: 12, answers: 20 },
      ]),
    ).toBe('Reviews on 2 days of the last 3. Busiest day: Tue 10 Mar, 12 words.')
  })

  it('splits days into weeks of seven, the last one possibly shorter', () => {
    const days = Array.from({ length: 16 }, (_, index) => index)
    expect(weeksOf(days).map((week) => week.length)).toEqual([7, 7, 2])
  })

  it('says what gave a hard word trouble', () => {
    const word = { id: 'w1', term: 'zeal', meaning: 'energy', lapses: 0, answers: 5, correct: 5 }
    expect(troubleOf({ ...word, lapses: 1, answers: 5, correct: 2 })).toBe(
      'forgotten once, 3 of 5 wrong',
    )
    expect(troubleOf({ ...word, lapses: 2 })).toBe('forgotten 2 times')
    expect(troubleOf({ ...word, correct: 4 })).toBe('1 of 5 wrong')
    expect(troubleOf(word)).toBe('')
  })
})
