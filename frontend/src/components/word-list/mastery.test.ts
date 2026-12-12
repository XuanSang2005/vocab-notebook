import { describe, expect, it } from 'vitest'
import type { MasteryMap } from '../../types/mastery.ts'
import type { Word } from '../../types/word.ts'
import { countMastery, describeMastery, masteryOf } from './mastery.ts'

const NOW = Date.parse('2026-03-10T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

function word(id: string): Word {
  return { id, term: id, meaning: '', example: null, tags: [], topicId: null, createdAt: '' }
}

const MAP: MasteryMap = {
  a: { level: 'familiar', due: new Date(NOW + 4 * DAY).toISOString(), lapses: 0 },
  b: { level: 'mastered', due: new Date(NOW + 40 * DAY).toISOString(), lapses: 0 },
  c: { level: 'familiar', due: new Date(NOW - DAY).toISOString(), lapses: 2 },
}

describe('masteryOf', () => {
  it("gives the word's entry, and counts a word the map does not know as new", () => {
    expect(masteryOf(MAP, 'a').level).toBe('familiar')
    // For example a word added after the map was loaded.
    expect(masteryOf(MAP, 'zzz')).toEqual({ level: 'new', due: null, lapses: 0 })
  })
})

describe('countMastery', () => {
  it('counts the words at each level, the unknown ones as new', () => {
    expect(countMastery([word('a'), word('b'), word('c'), word('d')], MAP)).toEqual({
      new: 1,
      learning: 0,
      familiar: 2,
      mastered: 1,
    })
  })
})

describe('describeMastery', () => {
  it('names the level and when the word is due', () => {
    expect(describeMastery(MAP.a!, NOW)).toBe('Familiar — due in 4 days')
    expect(describeMastery(MAP.b!, NOW)).toBe('Mastered — due in 1 month')
  })

  it('says a word is due now once its time has come, and how often it was forgotten', () => {
    expect(describeMastery(MAP.c!, NOW)).toBe('Familiar — due now, forgotten 2 times')
    expect(
      describeMastery({ level: 'learning', due: new Date(NOW).toISOString(), lapses: 1 }, NOW),
    ).toBe('Learning — due now, forgotten once')
  })

  it('says a new word was never reviewed', () => {
    expect(describeMastery({ level: 'new', due: null, lapses: 0 }, NOW)).toBe(
      'New — not reviewed yet',
    )
  })
})
