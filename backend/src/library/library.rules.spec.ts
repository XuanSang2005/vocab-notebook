import { copyName } from './library.rules'

describe('copyName', () => {
  it('keeps the name when the reader has no topic called that', () => {
    expect(copyName('Travel', ['Food', 'Travel plans'])).toBe('Travel')
  })

  it('adds the first free number when the name is taken, ignoring case', () => {
    expect(copyName('Travel', ['travel'])).toBe('Travel (2)')
    expect(copyName('Travel', ['Travel', 'TRAVEL (2)', 'Travel (4)'])).toBe('Travel (3)')
  })

  it('shortens a long name so the number still fits in 40 characters', () => {
    const long = 'Words for a very long trip around Europe' // 40 characters
    const copy = copyName(long, [long])

    expect(copy).toBe('Words for a very long trip around Eu (2)')
    expect(copy).toHaveLength(40)
  })

  it('does not end the shortened name with a space before the number', () => {
    const long = 'Words for a very long trip around E rope'
    expect(copyName(long, [long])).toBe('Words for a very long trip around E (2)')
  })
})
