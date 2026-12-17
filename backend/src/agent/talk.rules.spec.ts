import { readTalk, readTalkGrade, type TalkWord } from './talk.rules'

const HYGIENE: TalkWord = { id: 'w-hygiene', term: 'meet hygiene standards' }
const CREDIT: TalkWord = { id: 'w-credit', term: 'give someone credit for' }
const RUSH: TalkWord = { id: 'w-rush', term: 'the lunch rush' }
const CHANCE: TalkWord = { id: 'w-chance', term: "if I had the chance again, I'd" }
const WORDS = [HYGIENE, CREDIT, RUSH, CHANCE]

const FIRST = {
  question: 'What does your kitchen team do to stay clean and busy at noon?',
  words: [1, 3],
  sample: 'We meet hygiene standards by cleaning every hour, even during the lunch rush.',
}
const SECOND = {
  question: 'Who helped you most in your first job, and what would you do differently?',
  words: [2, 4],
  sample: "I give my old boss credit for my skills. If I had the chance again, I'd ask more.",
}

const json = (questions: unknown[] = [FIRST, SECOND]) => JSON.stringify({ questions })

describe('readTalk', () => {
  it('reads the questions, each with the ids of its words and a sample answer', () => {
    expect(readTalk(json(), WORDS)).toEqual({
      questions: [
        { question: FIRST.question, wordIds: ['w-hygiene', 'w-rush'], sample: FIRST.sample },
        { question: SECOND.question, wordIds: ['w-credit', 'w-chance'], sample: SECOND.sample },
      ],
    })
  })

  it('accepts three words to one question', () => {
    const talk = readTalk(
      json([
        { ...FIRST, words: [1, 3, 4] },
        { ...SECOND, words: [2, 5] },
      ]),
      [...WORDS, { id: 'w-fifth', term: 'short-staffed' }],
    )

    expect(talk?.questions.map((one) => one.wordIds.length)).toEqual([3, 2])
  })

  it.each([
    ['not JSON', 'questions'],
    ['no questions', JSON.stringify({ questions: [] })],
    ['words left out', json([FIRST])],
    ['a word in two questions', json([FIRST, { ...SECOND, words: [2, 3, 4] }])],
    ['a word named twice in one question', json([FIRST, { ...SECOND, words: [2, 4, 4] }])],
    ['a word that was not asked about', json([FIRST, { ...SECOND, words: [2, 5] }])],
    ['a number that is not a whole number', json([FIRST, { ...SECOND, words: [2, 4.5] }])],
    [
      'only one word to a question',
      json([FIRST, { ...SECOND, words: [2] }, { ...SECOND, words: [4] }]),
    ],
    ['four words to a question', json([{ ...FIRST, words: [1, 2, 3, 4] }])],
    [
      'a question without a question mark',
      json([FIRST, { ...SECOND, question: 'Tell me about your first job.' }]),
    ],
    [
      'a question that writes out its own word',
      json([{ ...FIRST, question: 'How does your kitchen meet hygiene standards?' }, SECOND]),
    ],
    [
      'a question that writes out another question’s word',
      json([FIRST, { ...SECOND, question: 'What is it like during the lunch rush at your job?' }]),
    ],
    ['no sample answer', json([FIRST, { ...SECOND, sample: ' ' }])],
    ['a sample answer that is far too long', json([FIRST, { ...SECOND, sample: 'a'.repeat(501) }])],
    ['too many questions', json([FIRST, SECOND, FIRST, SECOND, FIRST])],
  ])('turns away %s', (_case, answer) => {
    expect(readTalk(answer, WORDS)).toBeNull()
  })
})

describe('readTalkGrade', () => {
  const ANSWER = 'We clean a lot to meet hygiene standard, even in lunch rush.'
  const grade = (fields: object = {}) =>
    JSON.stringify({
      words: [
        { number: 2, verdict: 'minor', note: 'Thiếu "the": "the lunch rush".' },
        { number: 1, verdict: 'correct', note: 'Dùng đúng.' },
      ],
      feedback: 'Câu trả lời đúng ý câu hỏi.',
      better: 'We clean a lot to meet hygiene standards, even during the lunch rush.',
      ...fields,
    })

  it('reads a verdict and a note for each word, in the order asked', () => {
    expect(readTalkGrade(grade(), [HYGIENE, RUSH], ANSWER)).toEqual({
      words: [
        { wordId: 'w-hygiene', verdict: 'correct', note: 'Dùng đúng.' },
        { wordId: 'w-rush', verdict: 'minor', note: 'Thiếu "the": "the lunch rush".' },
      ],
      feedback: 'Câu trả lời đúng ý câu hỏi.',
      better: 'We clean a lot to meet hygiene standards, even during the lunch rush.',
    })
  })

  it('drops a better version that only repeats the answer', () => {
    expect(readTalkGrade(grade({ better: ` ${ANSWER} ` }), [HYGIENE, RUSH], ANSWER)?.better).toBe(
      '',
    )
  })

  it.each([
    ['not JSON', 'correct'],
    ['a word not judged', grade({ words: [{ number: 1, verdict: 'correct', note: 'Đúng.' }] })],
    [
      'a word judged twice',
      grade({
        words: [
          { number: 1, verdict: 'correct', note: 'Đúng.' },
          { number: 1, verdict: 'wrong', note: 'Sai.' },
          { number: 2, verdict: 'correct', note: 'Đúng.' },
        ],
      }),
    ],
    [
      'a word that was not asked about',
      grade({
        words: [
          { number: 1, verdict: 'correct', note: 'Đúng.' },
          { number: 2, verdict: 'correct', note: 'Đúng.' },
          { number: 3, verdict: 'correct', note: 'Đúng.' },
        ],
      }),
    ],
    [
      'an unknown verdict',
      grade({
        words: [
          { number: 1, verdict: 'great', note: 'Đúng.' },
          { number: 2, verdict: 'correct', note: 'Đúng.' },
        ],
      }),
    ],
    [
      'a word without a note',
      grade({
        words: [
          { number: 1, verdict: 'correct', note: '' },
          { number: 2, verdict: 'correct', note: 'Đúng.' },
        ],
      }),
    ],
    ['no feedback', grade({ feedback: '  ' })],
  ])('turns away %s', (_case, answer) => {
    expect(readTalkGrade(answer, [HYGIENE, RUSH], ANSWER)).toBeNull()
  })
})
