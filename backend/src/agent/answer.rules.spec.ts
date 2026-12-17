import { mentionsTerm, readAsked } from './answer.rules'

describe('mentionsTerm', () => {
  it.each([
    ['How do you get a better night’s sleep?', "get a better night's sleep"],
    ['Finish this: IF I HAD THE CHANCE AGAIN, I’D… what?', "if I had the chance again, I'd"],
    ['Does your kitchen meet hygiene standards?', 'meet hygiene standards'],
    ['Who do you give credit for your success?', 'give someone credit for'],
    ['Do you care more about price than comfort?', 'care more about A than B'],
    ['What do you want to achieve?', 'to achieve'],
  ])('finds the term in “%s”', (text, term) => {
    expect(mentionsTerm(text, term)).toBe(true)
  })

  it.each([
    ['How do you rest well before a big day?', "get a better night's sleep"],
    ['What would you change about your last job?', "if I had the chance again, I'd"],
    // Only whole words count.
    ['Do you fall asleep easily?', 'sleep'],
    // A pattern's short fixed part ("than") is not the phrase.
    ['Is tea better than coffee?', 'care more about A than B'],
  ])('does not find the term in “%s”', (text, term) => {
    expect(mentionsTerm(text, term)).toBe(false)
  })
})

describe('readAsked', () => {
  it('trims a question to one line', () => {
    expect(readAsked('  What do you do\n before a big day? ')).toBe(
      'What do you do before a big day?',
    )
  })

  it.each([
    ['not text', 42],
    ['empty', '   '],
    ['too short', 'Why?'],
    ['too long', `${'Why '.repeat(60)}?`],
    ['not a question', 'Tell me about your morning.'],
  ])('turns away a question that is %s', (_case, value) => {
    expect(readAsked(value)).toBeNull()
  })
})
