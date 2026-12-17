import Anthropic from '@anthropic-ai/sdk'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { fakeAiProviders, systemText } from '../testing/fake-ai'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { TopicsService } from '../topics/topics.service'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { TalkController } from './talk.controller'
import { TALK_MESSAGES } from './talk.rules'
import { TalkService } from './talk.service'

/** What the fake AI was asked, and what it answers. */
const create = vi.fn()

/** An answer shaped like the API's, carrying `text`. */
const answer = (text: string, stop_reason = 'end_turn') => ({
  stop_reason,
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text },
  ],
})

/** Questions about the four words of `addFour`, numbered in that order. */
const GOOD_TALK = JSON.stringify({
  questions: [
    {
      question: 'What does your kitchen do to stay clean when it gets busy at noon?',
      words: [1, 3],
      sample: 'We meet hygiene standards by cleaning every hour, even during the lunch rush.',
    },
    {
      question: 'Who helped you most in your first job, and what would you change now?',
      words: [2, 4],
      sample: "I give my first boss credit for my skills. If I had the chance again, I'd ask more.",
    },
  ],
})

/** The same questions with the fourth word left out: not usable. */
const BROKEN_TALK = GOOD_TALK.replace('[2, 4]', '[2]').replace('"words":[2,4]', '"words":[2]')

describe('the talk routes', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession

  beforeEach(async () => {
    create.mockReset()
    database = new FakeDatabase()
    session = createTestSession(database)
    const moduleRef = await Test.createTestingModule({
      controllers: [TalkController],
      providers: [
        ...session.providers,
        TalkService,
        TopicsService,
        WordsService,
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(Word), useValue: database.words },
        // A fake AI, so these tests never call the real API (and need no key).
        ...fakeAiProviders(create),
      ],
    }).compile()

    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  /** Four of the signed-in user's words, in the order the questions above number them. */
  async function addFour() {
    const words = app.get(WordsService)
    const userId = session.user!.id
    const add = (term: string, meaning: string, example?: string) =>
      words.create(userId, { term, meaning, example, tags: [] })
    return [
      await add('meet hygiene standards', 'đạt tiêu chuẩn vệ sinh', 'Our kitchen meets them.'),
      await add('give someone credit for', 'ghi nhận công của ai'),
      await add('the lunch rush', 'giờ cao điểm buổi trưa'),
      await add("if I had the chance again, I'd", 'nếu có cơ hội lần nữa, tôi sẽ'),
    ]
  }

  const ID = '11111111-1111-4111-8111-111111111111'
  const ids = (count: number) =>
    Array.from({ length: count }, (_, index) => ID.replace(/^1/, String(index + 2)))

  describe('POST /agent/talk', () => {
    const talk = (body: object) => request(app.getHttpServer()).post('/agent/talk').send(body)

    it('returns the questions, each with the ids of its words and a sample answer', async () => {
      const [hygiene, credit, rush, chance] = await addFour()
      create.mockResolvedValue(answer(GOOD_TALK))

      const response = await talk({ wordIds: [hygiene!.id, credit!.id, rush!.id, chance!.id] })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([
        {
          question: 'What does your kitchen do to stay clean when it gets busy at noon?',
          wordIds: [hygiene!.id, rush!.id],
          sample: 'We meet hygiene standards by cleaning every hour, even during the lunch rush.',
        },
        {
          question: 'Who helped you most in your first job, and what would you change now?',
          wordIds: [credit!.id, chance!.id],
          sample:
            "I give my first boss credit for my skills. If I had the chance again, I'd ask more.",
        },
      ])

      // The words go to the AI as data, numbered, without their ids, in one call.
      expect(create).toHaveBeenCalledTimes(1)
      const sent = create.mock.calls[0][0]
      expect(sent.model).toBe('claude-haiku-5-5')
      expect(systemText(sent)).toContain('exactly one question')
      expect(sent.output_config.format.type).toBe('json_schema')
      const content: string = sent.messages[0].content
      expect(content).toContain(
        '<word number="1">\n<term>meet hygiene standards</term>\n<meaning>đạt tiêu chuẩn vệ sinh</meaning>\n<learner_example>Our kitchen meets them.</learner_example>\n</word>',
      )
      expect(content).toContain('<word number="4">')
      expect(content).not.toContain(hygiene!.id)
    })

    it('asks once more when the first questions break the rules', async () => {
      const words = await addFour()
      create.mockResolvedValueOnce(answer(BROKEN_TALK)).mockResolvedValueOnce(answer(GOOD_TALK))

      const response = await talk({ wordIds: words.map((word) => word.id) })

      expect(response.status).toBe(200)
      expect(create).toHaveBeenCalledTimes(2)
    })

    it('answers 502 when the questions break the rules twice, and asks no more', async () => {
      const words = await addFour()
      create.mockResolvedValue(answer(BROKEN_TALK))

      const response = await talk({ wordIds: words.map((word) => word.id) })

      expect(response.status).toBe(502)
      expect(response.body.message).toBe(TALK_MESSAGES.badTalk)
      expect(create).toHaveBeenCalledTimes(2)
    })

    it('answers 422 when the AI declines', async () => {
      const words = await addFour()
      create.mockResolvedValue(answer('', 'refusal'))

      const response = await talk({ wordIds: words.map((word) => word.id) })

      expect(response.status).toBe(422)
      expect(create).toHaveBeenCalledTimes(1)
    })

    it('answers 404 for a word of another user, and never calls the AI', async () => {
      const [hygiene, credit, rush] = await addFour()
      const theirs = await app.get(WordsService).create(session.addUser().id, {
        term: 'secret',
        meaning: 'not yours',
        tags: [],
      })

      const response = await talk({ wordIds: [hygiene!.id, credit!.id, rush!.id, theirs.id] })

      expect(response.status).toBe(404)
      expect(create).not.toHaveBeenCalled()
    })

    it.each([
      [
        'answers 503 for a rejected key',
        new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()),
        503,
      ],
      [
        'answers 503 when the AI cannot be reached',
        new Anthropic.APIConnectionError({ message: 'offline' }),
        503,
      ],
    ])('%s', async (_case, error, status) => {
      const words = await addFour()
      create.mockRejectedValue(error)

      const response = await talk({ wordIds: words.map((word) => word.id) })

      expect(response.status).toBe(status)
      expect(JSON.stringify(response.body)).not.toContain('bad key')
    })

    it.each([
      ['no words', {}, TALK_MESSAGES.wordIdsRequired],
      ['three words', { wordIds: ids(3) }, TALK_MESSAGES.wordIdsTooFew],
      ['nine words', { wordIds: ids(9) }, TALK_MESSAGES.wordIdsTooMany],
      ['a word twice', { wordIds: [...ids(3), ids(1)[0]] }, TALK_MESSAGES.wordIdsNotUnique],
      ['an id that is not one', { wordIds: [...ids(3), 'rush'] }, TALK_MESSAGES.wordIdNotUuid],
    ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
      const response = await talk(body)

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 401 to a signed-out visitor', async () => {
      session.user = null

      const response = await talk({ wordIds: ids(4) })

      expect(response.status).toBe(401)
    })
  })

  describe('POST /agent/talk/grade', () => {
    const grade = (body: object) =>
      request(app.getHttpServer()).post('/agent/talk/grade').send(body)
    const QUESTION = 'What does your kitchen do to stay clean when it gets busy at noon?'
    const ANSWER = 'We clean every hour to meet hygiene standard, even in lunch rush.'

    it('returns a verdict and a note per word, a note on the answer and a better one', async () => {
      const [hygiene, , rush] = await addFour()
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            words: [
              { number: 1, verdict: 'minor', note: 'Thiếu "s": "standards".' },
              { number: 2, verdict: 'wrong', note: 'Cần "the lunch rush", có "the".' },
            ],
            feedback: 'Trả lời đúng câu hỏi.',
            better: 'We clean every hour to meet hygiene standards, even during the lunch rush.',
          }),
        ),
      )

      const response = await grade({
        question: ` ${QUESTION} `,
        wordIds: [hygiene!.id, rush!.id],
        answer: ` ${ANSWER} `,
      })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        words: [
          { wordId: hygiene!.id, verdict: 'minor', note: 'Thiếu "s": "standards".' },
          { wordId: rush!.id, verdict: 'wrong', note: 'Cần "the lunch rush", có "the".' },
        ],
        feedback: 'Trả lời đúng câu hỏi.',
        better: 'We clean every hour to meet hygiene standards, even during the lunch rush.',
      })
      const sent = create.mock.calls[0][0]
      expect(systemText(sent)).toContain('Judge each word on its own')
      expect(sent.messages[0].content).toBe(
        [
          `<question>${QUESTION}</question>`,
          '<word number="1">\n<term>meet hygiene standards</term>\n<meaning>đạt tiêu chuẩn vệ sinh</meaning>\n</word>',
          '<word number="2">\n<term>the lunch rush</term>\n<meaning>giờ cao điểm buổi trưa</meaning>\n</word>',
          `<learner_answer>${ANSWER}</learner_answer>`,
        ].join('\n'),
      )
    })

    it('answers 502 when a word is not judged', async () => {
      const [hygiene, , rush] = await addFour()
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            words: [{ number: 1, verdict: 'correct', note: 'Đúng.' }],
            feedback: 'Tốt.',
            better: '',
          }),
        ),
      )

      const response = await grade({
        question: QUESTION,
        wordIds: [hygiene!.id, rush!.id],
        answer: ANSWER,
      })

      expect(response.status).toBe(502)
      expect(response.body.message).toBe(TALK_MESSAGES.badGrade)
    })

    it('answers 404 for a word of another user, and never calls the AI', async () => {
      const theirs = await app.get(WordsService).create(session.addUser().id, {
        term: 'secret',
        meaning: 'not yours',
        tags: [],
      })

      const response = await grade({ question: QUESTION, wordIds: [theirs.id], answer: ANSWER })

      expect(response.status).toBe(404)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 422 when the AI declines', async () => {
      const [hygiene] = await addFour()
      create.mockResolvedValue(answer('', 'refusal'))

      const response = await grade({ question: QUESTION, wordIds: [hygiene!.id], answer: ANSWER })

      expect(response.status).toBe(422)
    })

    it.each([
      ['no question', { wordIds: ids(2), answer: ANSWER }, TALK_MESSAGES.questionRequired],
      [
        'a question that is too long',
        { question: 'a'.repeat(201), wordIds: ids(2), answer: ANSWER },
        TALK_MESSAGES.questionTooLong,
      ],
      [
        'no words',
        { question: QUESTION, wordIds: [], answer: ANSWER },
        TALK_MESSAGES.gradeWordIdsTooFew,
      ],
      [
        'four words',
        { question: QUESTION, wordIds: ids(4), answer: ANSWER },
        TALK_MESSAGES.gradeWordIdsTooMany,
      ],
      [
        'an empty answer',
        { question: QUESTION, wordIds: ids(2), answer: '  ' },
        TALK_MESSAGES.answerRequired,
      ],
      [
        'an answer that is too long',
        { question: QUESTION, wordIds: ids(2), answer: 'a'.repeat(501) },
        TALK_MESSAGES.answerTooLong,
      ],
    ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
      const response = await grade(body)

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 401 to a signed-out visitor', async () => {
      session.user = null

      const response = await grade({ question: QUESTION, wordIds: ids(2), answer: ANSWER })

      expect(response.status).toBe(401)
    })
  })
})
