import { readFocus, usableFocus } from './focus.rules'

describe('usableFocus', () => {
  it('takes words of the term side by side, as the term writes them', () => {
    expect(usableFocus('meet hygiene standards', 'Meet')).toBe('meet')
    expect(usableFocus('a clear career path', 'clear')).toBe('clear')
    expect(usableFocus('give someone credit for', 'credit for')).toBe('credit for')
  })

  it('turns away words that are not in the term as written', () => {
    expect(usableFocus('meet hygiene standards', 'meets')).toBeNull()
    expect(usableFocus('meet hygiene standards', 'meet standards')).toBeNull()
    expect(usableFocus('meet hygiene standards', 42)).toBeNull()
  })

  it('turns away a slot of a pattern, and key words that reach into one', () => {
    expect(usableFocus('give someone credit for', 'someone')).toBeNull()
    expect(usableFocus('give someone credit for', 'give someone')).toBeNull()
    expect(usableFocus('care more about A than B', 'than B')).toBeNull()
    expect(usableFocus('care more about A than B', 'more about')).toBe('more about')
  })

  it('turns away an article or "to" alone', () => {
    expect(usableFocus('a clear career path', 'a')).toBeNull()
    expect(usableFocus('to some extent', 'to')).toBeNull()
    expect(usableFocus('to some extent', 'to some')).toBe('to some')
  })
})

describe('readFocus', () => {
  const terms = ['meet hygiene standards', 'a clear career path', 'give someone credit for']

  it('gives the key words of each term by its place, null where none are usable', () => {
    const json = JSON.stringify({
      items: [
        { index: 1, focus: 'clear' },
        { index: 0, focus: 'reach' },
        { index: 2, focus: 'credit for' },
        { index: 2, focus: 'give' },
        { index: 7, focus: 'meet' },
      ],
    })

    expect(readFocus(json, terms)).toEqual([null, 'clear', 'credit for'])
  })

  it('gives nothing for an answer that is not JSON of the right shape', () => {
    expect(readFocus('not json', terms)).toEqual([null, null, null])
    expect(readFocus('{"items": 3}', terms)).toEqual([null, null, null])
  })
})
