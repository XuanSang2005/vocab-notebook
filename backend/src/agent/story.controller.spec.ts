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
import { StoryController } from './story.controller'
import { StoryService } from './story.service'
import { STORY_MESSAGES } from './story.rules'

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

/** A story answer that uses the four words of `addFour`, numbered in that order. */
const GOOD_STORY = JSON.stringify({
  passage:
    'Mai had a six-hour {{3|layover}} in Doha on her way home. At first she felt tired and a ' +
    'little lost, but the airport was bright and full of shops. She read the news on her ' +
    'phone to {{2|keep up with}} what was happening in Hanoi. A storm had {{1|affected}} many ' +
    'flights that day, so the gate was crowded. When her flight was finally called, she felt ' +
    'almost {{4|giddy}} with relief and walked quickly to the plane, smiling at everyone.',
  questions: [
    {
      question: 'Why was the gate crowded?',
      correct: 'A storm had changed many flights.',
      wrong: ['The shops were having a sale.', 'Her phone had stopped working.'],
    },
  ],
})

/** The same story with the fourth word left out: not usable. */
const BROKEN_STORY = GOOD_STORY.replace('{{4|giddy}}', 'happy')

describe('POST /agent/story', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession

  beforeEach(async () => {
    create.mockReset()
    database = new FakeDatabase()
    session = createTestSession(database)
    const moduleRef = await Test.createTestingModule({
      controllers: [StoryController],
      providers: [
        ...session.providers,
        StoryService,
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

  const story = (body: object) => request(app.getHttpServer()).post('/agent/story').send(body)

  /** Four of the signed-in user's words, in the order the stories above number them. */
  async function addFour() {
    const words = app.get(WordsService)
    const userId = session.user!.id
    const add = (term: string, meaning: string, partOfSpeech: Word['partOfSpeech'] = null) =>
      words.create(userId, { term, meaning, partOfSpeech, tags: [] })
    return [
      await add('affect', 'ảnh hưởng', 'verb'),
      await add('keep up with', 'theo kịp', 'phrasal-verb'),
      await add('layover', 'chặng dừng', 'noun'),
      await add('giddy', 'choáng váng vì vui'),
    ]
  }

  it('returns the passage cut into text and gaps, and the comprehension questions', async () => {
    const [affect, keepUp, layover, giddy] = await addFour()
    create.mockResolvedValue(answer(GOOD_STORY))

    const response = await story({ wordIds: [affect!.id, keepUp!.id, layover!.id, giddy!.id] })

    expect(response.status).toBe(200)
    const blanks = response.body.segments.filter((one: { type: string }) => one.type === 'blank')
    expect(blanks).toEqual([
      { type: 'blank', wordId: layover!.id, answer: 'layover' },
      { type: 'blank', wordId: keepUp!.id, answer: 'keep up with' },
      { type: 'blank', wordId: affect!.id, answer: 'affected' },
      { type: 'blank', wordId: giddy!.id, answer: 'giddy' },
    ])
    expect(response.body.segments[0]).toEqual({ type: 'text', text: 'Mai had a six-hour ' })
    expect(response.body.questions).toHaveLength(1)
    expect(response.body.questions[0].options).toHaveLength(3)

    // The words go to the AI as data, numbered, without their ids, in one call.
    expect(create).toHaveBeenCalledTimes(1)
    const sent = create.mock.calls[0][0]
    expect(sent.model).toBe('claude-haiku-5-5')
    expect(systemText(sent)).toContain('{{n|form}}')
    // The long fixed instructions are cached, so every story after the first reads them cheaply.
    expect(sent.system[0].cache_control).toEqual({ type: 'ephemeral' })
    expect(sent.output_config.format.type).toBe('json_schema')
    const content: string = sent.messages[0].content
    expect(content).toContain(
      '<word number="1">\n<term>affect</term>\n<meaning>ảnh hưởng</meaning>\n<part_of_speech>verb</part_of_speech>\n</word>',
    )
    expect(content).toContain('<word number="4">\n<term>giddy</term>')
    expect(content).not.toContain(affect!.id)
  })

  it('asks once more when the first passage breaks the rules', async () => {
    const words = await addFour()
    create.mockResolvedValueOnce(answer(BROKEN_STORY)).mockResolvedValueOnce(answer(GOOD_STORY))

    const response = await story({ wordIds: words.map((word) => word.id) })

    expect(response.status).toBe(200)
    expect(create).toHaveBeenCalledTimes(2)
  })

  it('answers 502 when the passage breaks the rules twice, and asks no more', async () => {
    const words = await addFour()
    create.mockResolvedValue(answer(BROKEN_STORY))

    const response = await story({ wordIds: words.map((word) => word.id) })

    expect(response.status).toBe(502)
    expect(response.body.message).toBe(STORY_MESSAGES.badStory)
    expect(create).toHaveBeenCalledTimes(2)
  })

  it('asks again when the answer is cut off', async () => {
    const words = await addFour()
    create
      .mockResolvedValueOnce(answer('{"passage":"Mai had', 'max_tokens'))
      .mockResolvedValueOnce(answer(GOOD_STORY))

    const response = await story({ wordIds: words.map((word) => word.id) })

    expect(response.status).toBe(200)
  })

  it('answers 422 when the AI declines', async () => {
    const words = await addFour()
    create.mockResolvedValue(answer('', 'refusal'))

    const response = await story({ wordIds: words.map((word) => word.id) })

    expect(response.status).toBe(422)
    expect(response.body.message).toBe(STORY_MESSAGES.declined)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('answers 404 for a word of another user, and never calls the AI', async () => {
    const [affect, keepUp, layover] = await addFour()
    const theirs = await app.get(WordsService).create(session.addUser().id, {
      term: 'secret',
      meaning: 'not yours',
      tags: [],
    })

    const response = await story({ wordIds: [affect!.id, keepUp!.id, layover!.id, theirs.id] })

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
    [
      'answers 502 for an AI fault',
      new Anthropic.InternalServerError(500, undefined, 'oops', new Headers()),
      502,
    ],
  ])('%s', async (_case, error, status) => {
    const words = await addFour()
    create.mockRejectedValue(error)

    const response = await story({ wordIds: words.map((word) => word.id) })

    expect(response.status).toBe(status)
    expect(JSON.stringify(response.body)).not.toContain('bad key')
  })

  const ID = '11111111-1111-4111-8111-111111111111'
  const ids = (count: number) =>
    Array.from({ length: count }, (_, index) => ID.replace(/^1/, String(index + 2)))

  it.each([
    ['no words', {}, STORY_MESSAGES.wordIdsRequired],
    ['words that are not a list', { wordIds: ID }, STORY_MESSAGES.wordIdsNotList],
    ['three words', { wordIds: ids(3) }, STORY_MESSAGES.wordIdsTooFew],
    ['seven words', { wordIds: ids(7) }, STORY_MESSAGES.wordIdsTooMany],
    ['a word twice', { wordIds: [...ids(3), ids(1)[0]] }, STORY_MESSAGES.wordIdsNotUnique],
    ['an id that is not one', { wordIds: [...ids(3), 'giddy'] }, STORY_MESSAGES.wordIdNotUuid],
  ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
    const response = await story(body)

    expect(response.status).toBe(400)
    expect([response.body.message].flat().join(' ')).toContain(message)
    expect(create).not.toHaveBeenCalled()
  })

  it('answers 401 to a signed-out visitor', async () => {
    session.user = null

    const response = await story({ wordIds: ids(4) })

    expect(response.status).toBe(401)
  })
})
