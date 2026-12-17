import { fitsGap, fitsTerm, isFormOf, readStory, STORY_LIMITS, type StoryWord } from './story.rules'

const AFFECT: StoryWord = { id: 'w-affect', term: 'affect' }
const KEEP_UP: StoryWord = { id: 'w-keep', term: 'keep up with' }
const LAYOVER: StoryWord = { id: 'w-layover', term: 'layover' }
const GIDDY: StoryWord = { id: 'w-giddy', term: 'giddy' }
const WORDS = [AFFECT, KEEP_UP, LAYOVER, GIDDY]

/** About 80 words, each of the four used once. */
const PASSAGE =
  'Mai had a six-hour {{3|layover}} in Doha on her way home. At first she felt tired and a ' +
  'little lost, but the airport was bright and full of shops. She read the news on her phone ' +
  'to {{2|keep up with}} what was happening in Hanoi. A storm had {{1|affected}} many flights ' +
  'that day, so the gate was crowded. When her flight was finally called, she felt almost ' +
  '{{4|giddy}} with relief and walked quickly to the plane, smiling at everyone she passed.'

const QUESTION = {
  question: 'Why was the gate crowded?',
  correct: 'A storm had changed many flights.',
  wrong: ['The shops were having a sale.', 'Her phone had stopped working.'],
}

/** The AI's answer as JSON, the passage and questions given or the defaults. */
const json = (fields: { passage?: string; questions?: unknown[] } = {}) =>
  JSON.stringify({ passage: PASSAGE, questions: [QUESTION], ...fields })

/** A random source that always picks the same place: keeps the options in a known order. */
const noShuffle = () => 0.999

describe('readStory', () => {
  it('cuts the passage into text and blanks, each blank naming its word and the form used', () => {
    const story = readStory(json(), WORDS, noShuffle)

    expect(story).not.toBeNull()
    const blanks = story!.segments.filter((segment) => segment.type === 'blank')
    expect(blanks).toEqual([
      { type: 'blank', wordId: 'w-layover', answer: 'layover' },
      { type: 'blank', wordId: 'w-keep', answer: 'keep up with' },
      { type: 'blank', wordId: 'w-affect', answer: 'affected' },
      { type: 'blank', wordId: 'w-giddy', answer: 'giddy' },
    ])
    expect(story!.segments[0]).toEqual({ type: 'text', text: 'Mai had a six-hour ' })
    expect(story!.segments.at(-1)).toMatchObject({ type: 'text' })
    // Put back together, the passage reads as the AI wrote it, without the markers.
    const text = story!.segments
      .map((segment) => (segment.type === 'text' ? segment.text : segment.answer))
      .join('')
    expect(text).toContain('A storm had affected many flights')
    expect(text).not.toMatch(/[{}|]/)
  })

  it('keeps the comprehension questions, with the right option among three', () => {
    const story = readStory(json(), WORDS, noShuffle)

    expect(story!.questions).toHaveLength(1)
    const [question] = story!.questions
    expect(question!.question).toBe('Why was the gate crowded?')
    expect(question!.options).toHaveLength(3)
    expect(question!.options[question!.answer]).toBe('A storm had changed many flights.')
  })

  it.each([
    ['a word left out', PASSAGE.replace('{{4|giddy}}', 'happy')],
    ['a word used twice', PASSAGE.replace('{{4|giddy}}', '{{1|affected}}')],
    ['a marker for a word not asked for', PASSAGE.replace('{{4|giddy}}', '{{5|giddy}}')],
    ['a marker with no form', PASSAGE.replace('{{4|giddy}}', '{{4|}}')],
    ['a marker left broken', PASSAGE.replace('{{4|giddy}}', '{{4 giddy}}')],
    ['a form that is another word', PASSAGE.replace('{{1|affected}}', '{{1|changed}}')],
    ['a word also written outside its marker', `${PASSAGE} Delays affect everyone.`],
    ['a phrase also written outside its marker', `${PASSAGE} She will keep up with it.`],
    ['a passage far too short', '{{1|Affect}} {{2|keep up with}} {{3|layover}} {{4|giddy}}.'],
    ['a passage far too long', `${PASSAGE} ${'And then she waited a while longer. '.repeat(20)}`],
  ])('turns away a passage with %s', (_, passage) => {
    expect(readStory(json({ passage }), WORDS)).toBeNull()
  })

  it('turns away an answer that is not the JSON asked for', () => {
    expect(readStory('not json', WORDS)).toBeNull()
    expect(readStory('null', WORDS)).toBeNull()
    expect(readStory(JSON.stringify({ questions: [] }), WORDS)).toBeNull()
  })

  it('accepts spaces inside a marker and keeps the form as written', () => {
    const passage = PASSAGE.replace('{{1|affected}}', '{{ 1 | Affected }}')
    const story = readStory(json({ passage }), WORDS)

    expect(story!.segments).toContainEqual({
      type: 'blank',
      wordId: 'w-affect',
      answer: 'Affected',
    })
  })

  it('drops a comprehension question that cannot be answered, but keeps the passage', () => {
    const story = readStory(
      json({
        questions: [
          { ...QUESTION, wrong: ['Only one wrong answer.'] },
          { ...QUESTION, question: '' },
          { ...QUESTION, wrong: [QUESTION.correct, 'Something else.'] },
          { ...QUESTION, question: 'Where was Mai?' },
        ],
      }),
      WORDS,
    )

    expect(story!.questions.map((question) => question.question)).toEqual(['Where was Mai?'])
  })

  it(`keeps at most ${STORY_LIMITS.questionsMax} comprehension questions`, () => {
    const story = readStory(
      json({
        questions: ['One?', 'Two?', 'Three?'].map((question) => ({ ...QUESTION, question })),
      }),
      WORDS,
    )

    expect(story!.questions.map((question) => question.question)).toEqual(['One?', 'Two?'])
  })
})

describe('isFormOf', () => {
  it.each([
    ['affected', 'affect'],
    ['affects', 'affect'],
    ['Affecting', 'affect'],
    ['kept up with', 'keep up with'],
    ['keeping up with', 'keep up with'],
    ['layovers', 'layover'],
    ['carried', 'carry'],
    ['running', 'run'],
    ['children', 'child'],
    ['analyses', 'analysis'],
    ['well known', 'well-known'],
    ['café', 'cafe'],
    ['postpone', 'to postpone'],
    ['layover', 'a layover'],
  ])('"%s" is a form of "%s"', (form, term) => {
    expect(isFormOf(form, term)).toBe(true)
  })

  it.each([
    ['changed', 'affect'],
    ['effect', 'affect'],
    ['keep with', 'keep up with'],
    ['artificial', 'art'],
    ['', 'affect'],
  ])('"%s" is not a form of "%s"', (form, term) => {
    expect(isFormOf(form, term)).toBe(false)
  })
})

describe('fitsTerm', () => {
  it.each([
    ['affected', 'affect'],
    ['kept up with', 'keep up with'],
    ['cares more about', 'care more about A than B'],
    ['care more about', 'Care more about A than B'],
    ['cup of tea', "sb's cup of tea"],
    ['into account', 'take X into account'],
  ])('"%s" fits "%s"', (form, term) => {
    expect(fitsTerm(form, term)).toBe(true)
  })

  it.each([
    // The words put in the slots are the sentence's, not the learner's: no one could guess them.
    ['cares more about her garden than about the news', 'care more about A than B'],
    ['care more about A than B', 'care more about A than B'],
    // Only the longest fixed part: a gap of "than" alone tests nothing.
    ['than', 'care more about A than B'],
    ['changed', 'affect'],
  ])('"%s" does not fit "%s"', (form, term) => {
    expect(fitsTerm(form, term)).toBe(false)
  })
})

describe('readStory with a pattern word', () => {
  const CARE: StoryWord = { id: 'w-care', term: 'care more about A than B' }

  it('takes the longest fixed part as the gap, with the slots filled in the text', () => {
    const passage = PASSAGE.replace(
      'that day, so',
      'that day. Mai {{5|cares more about}} comfort than speed, so',
    )
    const story = readStory(json({ passage }), [...WORDS, CARE], noShuffle)

    expect(story).not.toBeNull()
    expect(story!.segments).toContainEqual({
      type: 'blank',
      wordId: 'w-care',
      answer: 'cares more about',
    })
  })

  it('turns away a gap that holds the words put in the slots', () => {
    const passage = PASSAGE.replace(
      'that day, so',
      'that day. Mai {{5|cares more about comfort than speed}}, so',
    )
    expect(readStory(json({ passage }), [...WORDS, CARE], noShuffle)).toBeNull()
  })
})

describe('readStory with key words', () => {
  const MEET: StoryWord = { id: 'w-meet', term: 'meet hygiene standards', focus: 'meet' }
  const withMeet = (marked: string) =>
    PASSAGE.replace('that day, so', `that day. The café had ${marked} hygiene standards, so`)

  it('takes the key words alone as the gap, the rest of the phrase left in the text', () => {
    const story = readStory(json({ passage: withMeet('{{5|met}}') }), [...WORDS, MEET], noShuffle)

    expect(story).not.toBeNull()
    expect(story!.segments).toContainEqual({ type: 'blank', wordId: 'w-meet', answer: 'met' })
  })

  it('turns away a gap that holds the whole phrase, or another word', () => {
    const whole = PASSAGE.replace(
      'that day, so',
      'that day. The café {{5|met hygiene standards}}, so',
    )
    expect(readStory(json({ passage: whole }), [...WORDS, MEET], noShuffle)).toBeNull()
    expect(
      readStory(json({ passage: withMeet('{{5|reached}}') }), [...WORDS, MEET], noShuffle),
    ).toBeNull()
  })

  it('turns away a passage that writes the key words out elsewhere', () => {
    const passage = withMeet('{{5|met}}').replace('Mai had', 'Mai, about to meet a friend, had')
    expect(readStory(json({ passage }), [...WORDS, MEET], noShuffle)).toBeNull()
  })
})

describe('fitsGap', () => {
  it('asks for a form of the key words when the word has some, else as fitsTerm does', () => {
    expect(fitsGap('met', { id: 'a', term: 'meet hygiene standards', focus: 'meet' })).toBe(true)
    expect(
      fitsGap('met hygiene standards', { id: 'a', term: 'meet hygiene standards', focus: 'meet' }),
    ).toBe(false)
    expect(fitsGap('met hygiene standards', { id: 'a', term: 'meet hygiene standards' })).toBe(true)
    expect(
      fitsGap('credit for', { id: 'b', term: 'give someone credit for', focus: 'credit for' }),
    ).toBe(true)
  })
})
