import { describe, expect, it } from 'vitest'
import { focusInTerm, splitAtFocus } from './focus.ts'

describe('splitAtFocus', () => {
  it('cuts the term around its key words, as the term writes them', () => {
    expect(splitAtFocus('meet hygiene standards', 'Meet')).toEqual({
      before: '',
      focus: 'meet',
      after: ' hygiene standards',
    })
    expect(splitAtFocus('a clear career path', 'clear')).toEqual({
      before: 'a ',
      focus: 'clear',
      after: ' career path',
    })
    expect(splitAtFocus('give someone credit for', ' credit  for ')).toEqual({
      before: 'give someone ',
      focus: 'credit for',
      after: '',
    })
  })

  it('turns away words that are not side by side in the term, or too many', () => {
    expect(splitAtFocus('meet hygiene standards', 'meet standards')).toBeNull()
    expect(splitAtFocus('meet hygiene standards', 'mee')).toBeNull()
    expect(splitAtFocus('as a matter of fact', 'a matter of fact')).toBeNull()
    expect(splitAtFocus('meet hygiene standards', '  ')).toBeNull()
  })
})

describe('focusInTerm', () => {
  it('finds a run of the term’s words and gives it as the term writes it', () => {
    expect(focusInTerm('meet hygiene standards', 'meet')).toBe('meet')
    expect(focusInTerm('a clear career path', 'Clear')).toBe('clear')
    expect(focusInTerm('give someone credit for', '  credit   FOR ')).toBe('credit for')
    expect(focusInTerm('get a better night’s sleep', "night's sleep")).toBe('night’s sleep')
  })

  it('accepts the whole of a short term', () => {
    expect(focusInTerm('effect', 'effect')).toBe('effect')
    expect(focusInTerm('smell awful', 'smell awful')).toBe('smell awful')
  })

  it('turns away words that are not side by side in the term, or not in it', () => {
    expect(focusInTerm('meet hygiene standards', 'meet standards')).toBeNull()
    expect(focusInTerm('meet hygiene standards', 'reach')).toBeNull()
    expect(focusInTerm('meet hygiene standards', 'mee')).toBeNull()
    expect(focusInTerm('meet hygiene standards', '')).toBeNull()
  })

  it('turns away more than three words', () => {
    expect(focusInTerm('as a matter of fact', 'a matter of fact')).toBeNull()
    expect(focusInTerm('as a matter of fact', 'matter of fact')).toBe('matter of fact')
  })

  it('leaves out the punctuation that ends a word in the term', () => {
    expect(focusInTerm('by the way, honestly', 'the way')).toBe('the way')
  })
})
