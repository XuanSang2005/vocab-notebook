import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import {
  availableKinds,
  blankOut,
  buildQuiz,
  grade,
  isCorrect,
  KINDS,
  makeQuestion,
  retryQuestion,
  sameText,
  scramble,
  shuffle,
  type Random,
} from './quiz.ts'

function word(term: string, meaning: string, example: string | null = null): Word {
  return {
    id: term,
    term,
    meaning,
    example,
    tags: [],
    topicId: null,
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

const LAYOVER = word('layover', 'A short stop between flights.', 'A six-hour layover in Doha.')
const GIDDY = word('giddy', 'Dizzy with happiness.')
const WANDERLUST = word('wanderlust', 'A strong urge to travel.', 'My wanderlust never rests.')
const SERENDIPITY = word('serendipity', 'A happy accident.', 'It was pure serendipity.')
const POOL = [LAYOVER, GIDDY, WANDERLUST, SERENDIPITY]

/** A "random" number that leaves a shuffle as it was, and picks the last of any list. */
const last: Random = () => 0.999

/** Hands out the given numbers in turn, then keeps giving the final one. */
function sequence(...numbers: number[]): Random {
  let turn = 0
  return () => numbers[Math.min(turn++, numbers.length - 1)]!
}

describe('shuffle', () => {
  it('returns the same items in an order set by the random numbers, without touching the input', () => {
    const items = [1, 2, 3, 4]
    // Always picking the first candidate moves every item one place to the left.
    expect(shuffle(items, () => 0)).toEqual([2, 3, 4, 1])
    expect(shuffle(items, last)).toEqual([1, 2, 3, 4])
    expect(items).toEqual([1, 2, 3, 4])
  })
})

describe('sameText', () => {
  it('ignores case, spaces around and repeated spaces between', () => {
    expect(sameText('  Give   UP ', 'give up')).toBe(true)
    expect(sameText('giveup', 'give up')).toBe(false)
  })

  it('treats an accent typed as a separate mark like the single letter', () => {
    expect(sameText('café', 'café')).toBe(true)
    expect(sameText('cafe', 'café')).toBe(false)
  })
})

describe('blankOut', () => {
  it('cuts the example at each place the term stands, whatever its case', () => {
    expect(blankOut('A six-hour layover in Doha.', 'layover')).toEqual(['A six-hour ', ' in Doha.'])
    expect(blankOut('Layover after layover!', 'layover')).toEqual(['', ' after ', '!'])
  })

  it('reads a term with signs in it as plain text', () => {
    expect(blankOut('I write C++ at work.', 'c++')).toEqual(['I write ', ' at work.'])
  })

  it('gives nothing when the example is missing, lacks the term, or is only the term', () => {
    expect(blankOut(null, 'layover')).toBeNull()
    expect(blankOut('A long stop.', 'layover')).toBeNull()
    expect(blankOut('Layover.', 'layover')).toBeNull()
  })
})

describe('scramble', () => {
  it('mixes the letters of each word of the term, in lower case', () => {
    expect(scramble('Layover', () => 0)).toBe('ayoverl')
    expect(scramble('Give up', () => 0)).toBe('iveg pu')
  })

  it('never returns the term itself', () => {
    // These numbers leave every shuffle unchanged, so the first letter is moved instead.
    expect(scramble('layover', last)).toBe('ayoverl')
  })

  it('gives nothing for a term too short or made of one letter', () => {
    expect(scramble('ok')).toBeNull()
    expect(scramble('aaa')).toBeNull()
  })
})

describe('makeQuestion', () => {
  it('offers the word among three others for a multiple-choice question', () => {
    const question = makeQuestion(LAYOVER, 'choose-meaning', POOL, last)
    expect(question).toEqual({
      kind: 'choose-meaning',
      word: LAYOVER,
      options: [LAYOVER, GIDDY, WANDERLUST, SERENDIPITY],
    })
  })

  it('never offers two answers that read the same', () => {
    const twin = word('stopover', 'a short stop between FLIGHTS.')
    const extra = word('jet lag', 'Tiredness after a long flight.')
    const question = makeQuestion(LAYOVER, 'choose-meaning', [LAYOVER, twin, GIDDY, extra], last)
    expect(question).toMatchObject({ options: [LAYOVER, GIDDY, extra] })
  })

  it('does not ask multiple choice with fewer than three answers', () => {
    expect(makeQuestion(LAYOVER, 'choose-meaning', [LAYOVER, GIDDY])).toBeNull()
    expect(makeQuestion(LAYOVER, 'choose-term', [LAYOVER, GIDDY])).toBeNull()
  })

  it('shows the word with its own meaning or with another, for true or false', () => {
    expect(makeQuestion(LAYOVER, 'true-false', POOL, sequence(0.1))).toMatchObject({
      shown: LAYOVER,
    })
    expect(makeQuestion(LAYOVER, 'true-false', POOL, sequence(0.9, 0))).toMatchObject({
      shown: GIDDY,
    })
    expect(makeQuestion(LAYOVER, 'true-false', [LAYOVER])).toBeNull()
  })

  it('asks to fill the blank only when the example uses the term', () => {
    expect(makeQuestion(LAYOVER, 'fill-blank', POOL)).toMatchObject({
      parts: ['A six-hour ', ' in Doha.'],
    })
    expect(makeQuestion(GIDDY, 'fill-blank', POOL)).toBeNull()
  })

  it('can always ask to type the word', () => {
    expect(makeQuestion(GIDDY, 'type-term', [GIDDY])).toEqual({ kind: 'type-term', word: GIDDY })
  })
})

describe('buildQuiz', () => {
  it('asks one question per word, the kinds taking turns', () => {
    const words = [LAYOVER, WANDERLUST, SERENDIPITY, LAYOVER, WANDERLUST, SERENDIPITY]
    const quiz = buildQuiz(words, POOL, last, availableKinds(false))
    expect(quiz.map((question) => question.word)).toEqual(words)
    expect(quiz.map((question) => question.kind)).toEqual(
      KINDS.filter((kind) => kind !== 'listen-type'),
    )
  })

  it('asks to type the word heard only where the browser can speak', () => {
    const words = [...POOL, LAYOVER, WANDERLUST, SERENDIPITY]
    expect(buildQuiz(words, POOL, last, availableKinds(true)).map((q) => q.kind)).toEqual([
      ...KINDS,
    ])
    expect(buildQuiz(words, POOL, last, availableKinds(false)).map((q) => q.kind)).not.toContain(
      'listen-type',
    )
    // jsdom cannot speak, so that is the default here.
    expect(buildQuiz(words, POOL, last).map((q) => q.kind)).not.toContain('listen-type')
  })

  it('passes over a kind that cannot be asked about a word', () => {
    // No example to cut a blank into, and too few words for multiple choice.
    const pool = [GIDDY, word('zeal', 'Great energy.')]
    expect(buildQuiz(pool, pool, last).map((question) => question.kind)).toEqual([
      'type-term',
      'true-false',
    ])
  })

  it('still tests a notebook with a single word', () => {
    expect(buildQuiz([GIDDY], [GIDDY], last)).toEqual([{ kind: 'type-term', word: GIDDY }])
  })
})

describe('retryQuestion', () => {
  it('asks about the same word with the next kind that fits', () => {
    const first = makeQuestion(LAYOVER, 'choose-meaning', POOL, last)!
    expect(retryQuestion(first, POOL, last)).toEqual({ kind: 'type-term', word: LAYOVER })

    // Giddy has no example, so "fill in the blank" is passed over.
    const second = makeQuestion(GIDDY, 'true-false', POOL, last)!
    expect(retryQuestion(second, POOL, last)).toMatchObject({ kind: 'choose-term', word: GIDDY })
  })

  it('goes back to the first kind after the last', () => {
    const question = makeQuestion(LAYOVER, 'unscramble', POOL, last)!
    expect(retryQuestion(question, POOL, last, availableKinds(false))).toMatchObject({
      kind: 'choose-meaning',
    })
    expect(retryQuestion(question, POOL, last, availableKinds(true))).toEqual({
      kind: 'listen-type',
      word: LAYOVER,
    })
    const heard = makeQuestion(LAYOVER, 'listen-type', POOL, last)!
    expect(retryQuestion(heard, POOL, last, availableKinds(true))).toMatchObject({
      kind: 'choose-meaning',
    })
  })

  it('moves on from a kind the browser can no longer ask', () => {
    const heard = makeQuestion(LAYOVER, 'listen-type', POOL, last)!
    expect(retryQuestion(heard, POOL, last, availableKinds(false))).toMatchObject({
      kind: 'choose-meaning',
    })
  })
})

describe('grade', () => {
  it('tells an exact typed answer from a slip and from a wrong one, in every typed kind', () => {
    for (const kind of ['type-term', 'fill-blank', 'unscramble', 'listen-type'] as const) {
      const question = makeQuestion(LAYOVER, kind, POOL, last)!
      expect(grade(question, 'Layover')).toBe('exact')
      expect(grade(question, 'layovr')).toBe('close')
      expect(grade(question, 'stopover')).toBe('wrong')
      expect(grade(question, '')).toBe('wrong')
    }
  })

  it('never calls another word of the pool a slip', () => {
    const giddy = word('giddy', 'Dizzy with happiness.')
    const kiddy = word('kiddy', 'A child.')
    const question = makeQuestion(giddy, 'type-term', [giddy, kiddy])!
    expect(grade(question, 'kiddy')).toBe('close')
    expect(grade(question, 'kiddy', [giddy, kiddy])).toBe('wrong')
    expect(isCorrect(question, 'kiddy', [giddy, kiddy])).toBe(false)
  })

  it('grades a picked answer exact or wrong, never close', () => {
    const question = makeQuestion(LAYOVER, 'choose-term', POOL, last)!
    expect(grade(question, LAYOVER.id)).toBe('exact')
    expect(grade(question, GIDDY.id)).toBe('wrong')
    expect(grade(question, 'layovr')).toBe('wrong')
  })
})

describe('isCorrect', () => {
  it('accepts the typed term whatever its case and spacing, and a small slip', () => {
    const question = makeQuestion(LAYOVER, 'type-term', POOL)!
    expect(isCorrect(question, ' LayOver ')).toBe(true)
    expect(isCorrect(question, 'layovers')).toBe(true)
    expect(isCorrect(question, 'layoffs')).toBe(false)
    expect(isCorrect(question, '')).toBe(false)
  })

  it('marks the word heard like a typed word', () => {
    const question = makeQuestion(LAYOVER, 'listen-type', POOL)!
    expect(question).toEqual({ kind: 'listen-type', word: LAYOVER })
    expect(isCorrect(question, '  LAYOVER ')).toBe(true)
    expect(isCorrect(question, 'lay over')).toBe(true)
    expect(isCorrect(question, 'leftover')).toBe(false)
  })

  it('accepts the option that is the word itself', () => {
    const question = makeQuestion(LAYOVER, 'choose-term', POOL, last)!
    expect(isCorrect(question, LAYOVER.id)).toBe(true)
    expect(isCorrect(question, GIDDY.id)).toBe(false)
  })

  it('accepts "true" only when the meaning shown is the word’s own', () => {
    const truthful = makeQuestion(LAYOVER, 'true-false', POOL, sequence(0.1))!
    expect(isCorrect(truthful, true)).toBe(true)
    expect(isCorrect(truthful, false)).toBe(false)

    const untruthful = makeQuestion(LAYOVER, 'true-false', POOL, sequence(0.9, 0))!
    expect(isCorrect(untruthful, false)).toBe(true)
    expect(isCorrect(untruthful, true)).toBe(false)
  })
})

describe('Penny’s kinds of question', () => {
  const GO = word('go', 'move to a place')

  it('takes the word as the sentence uses it as right, and its spelling slips as slips', () => {
    const question = {
      kind: 'context-blank' as const,
      word: GO,
      parts: ['We ', ' home.'],
      answer: 'went',
    }

    expect(grade(question, 'went')).toBe('exact')
    expect(grade(question, ' Went ')).toBe('exact')
    expect(grade(question, 'wnet')).toBe('close')
  })

  it('takes the word in another form than the sentence needs as right but for a slip', () => {
    const question = {
      kind: 'context-blank' as const,
      word: GO,
      parts: ['We ', ' home.'],
      answer: 'went',
    }

    expect(grade(question, 'go')).toBe('close')
    expect(grade(question, 'walked')).toBe('wrong')
    expect(grade(question, '')).toBe('wrong')
  })

  it('takes only the good sentence of a pick-usage question', () => {
    const question = {
      kind: 'pick-usage' as const,
      word: GO,
      options: [
        { sentence: 'a', note: '' },
        { sentence: 'b', note: '' },
        { sentence: 'c', note: '' },
      ],
      answer: 2,
    }

    expect(grade(question, '2')).toBe('exact')
    expect(grade(question, '0')).toBe('wrong')
    expect(grade(question, '')).toBe('wrong')
  })

  it('makes a write-sentence question, but none of the kinds Penny writes', () => {
    expect(makeQuestion(GO, 'write-sentence', POOL)).toEqual({ kind: 'write-sentence', word: GO })
    expect(makeQuestion(GO, 'context-blank', POOL)).toBeNull()
    expect(makeQuestion(GO, 'pick-usage', POOL)).toBeNull()
    expect(makeQuestion(GO, 'translate', POOL)).toBeNull()
  })

  it('asks the word again with one of the app’s own kinds after a wrong answer to Penny’s', () => {
    const question = { kind: 'translate' as const, word: LAYOVER, vietnamese: 'x', reference: 'y' }

    expect(retryQuestion(question, POOL, last, KINDS).kind).toBe('choose-meaning')
  })
})

describe('questions about a phrase with key words', () => {
  const MEET: Word = {
    ...word(
      'meet hygiene standards',
      'Đạt tiêu chuẩn vệ sinh.',
      'Every kitchen must meet hygiene standards.',
    ),
    focus: 'meet',
  }

  it('leaves only the key words out of the example', () => {
    expect(makeQuestion(MEET, 'fill-blank', POOL)).toEqual({
      kind: 'fill-blank',
      word: MEET,
      parts: ['Every kitchen must ', ' hygiene standards.'],
      answer: 'meet',
    })
  })

  it('leaves the whole term out of an example that shows it but not the key words alone', () => {
    const phrase = { ...MEET, focus: null }
    expect(makeQuestion(phrase, 'fill-blank', POOL)).toEqual({
      kind: 'fill-blank',
      word: phrase,
      parts: ['Every kitchen must ', '.'],
    })
  })

  it('grades the gaps against the key words, and the whole phrase as right too', () => {
    for (const kind of ['fill-blank', 'type-term'] as const) {
      const question = makeQuestion(MEET, kind, POOL)!
      expect(grade(question, 'Meet')).toBe('exact')
      expect(grade(question, 'meet hygiene standards')).toBe('exact')
      expect(grade(question, 'meat')).toBe('close')
      expect(grade(question, 'reach')).toBe('wrong')
    }
  })

  it('still grades a fill-blank question made before key words against the whole term', () => {
    const question = {
      kind: 'fill-blank' as const,
      word: MEET,
      parts: ['Every kitchen must ', '.'],
    }
    expect(grade(question, 'meet hygiene standards')).toBe('exact')
    expect(grade(question, 'meet')).toBe('close')
  })

  it('grades Penny’s gap against the key words as her sentence uses them', () => {
    const question = {
      kind: 'context-blank' as const,
      word: MEET,
      parts: ['The café failed to ', ' hygiene standards.'],
      answer: 'met',
    }
    expect(grade(question, 'met')).toBe('exact')
    expect(grade(question, 'met hygiene standards')).toBe('exact')
    expect(grade(question, 'meet')).toBe('close')
    expect(grade(question, 'reached')).toBe('wrong')
  })
})
