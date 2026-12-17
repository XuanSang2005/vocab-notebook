import { patternParts } from './term-pattern'

describe('patternParts', () => {
  it.each([
    ['care more about A than B', ['care more about', 'than']],
    ['Care more about A than B', ['Care more about', 'than']],
    ["sb's cup of tea", ['cup of tea']],
    ['make sb do sth', ['make', 'do']],
    ['remind someone of something', ['remind', 'of']],
    ['take X into account', ['take', 'into account']],
    ['enjoy oneself', ['enjoy']],
    ['lose one’s temper', ['lose', 'temper']],
    ['as ... as possible', ['as', 'as possible']],
  ])('"%s" is a pattern with the fixed parts %j', (term, parts) => {
    expect(patternParts(term)).toEqual(parts)
  })

  it.each(['keep up with', 'A piece of cake', 'I see', 'one of a kind', 'Plan B', 'affect'])(
    '"%s" is not a pattern',
    (term) => {
      expect(patternParts(term)).toBeNull()
    },
  )
})
