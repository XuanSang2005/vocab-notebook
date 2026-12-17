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
  it('gives the key words as the term writes them, curly apostrophes and all', () => {
    expect(focusInTerm('get a better night’s sleep', "night's sleep")).toBe('night’s sleep')
    expect(focusInTerm('by the way, honestly', 'the way')).toBe('the way')
  })
})
