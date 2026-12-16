import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { AI_CLIENT } from './ai-client'
import { FocusController } from './focus.controller'
import { FocusService } from './focus.service'

/** What the fake AI was last asked, and what it answers next. */
const create = vi.fn()

/** An answer shaped like the API's, carrying `text`. */
const answer = (text: string, stop_reason = 'end_turn') => ({
  stop_reason,
  content: [{ type: 'text', text }],
})

describe('POST /agent/word-focus', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession

  beforeEach(async () => {
    create.mockReset()
    database = new FakeDatabase()
    session = createTestSession(database)
    const moduleRef = await Test.createTestingModule({
      controllers: [FocusController],
      providers: [
        ...session.providers,
        FocusService,
        WordsService,
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(Word), useValue: database.words },
        // A fake AI, so these tests never call the real API (and need no key).
        { provide: AI_CLIENT, useValue: { messages: { create } } },
      ],
    }).compile()

    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  /** Stores a word of the signed-in user and returns it. */
  async function addWord(term: string, focus: string | null = null): Promise<Word> {
    return database.words.save(
      database.words.create({
        userId: session.user!.id,
        term,
        meaning: `meaning of ${term}`,
        example: null,
        ipa: null,
        partOfSpeech: null,
        notes: null,
        focus,
        tags: [],
        topicId: null,
      }),
    )
  }

  const fill = (wordIds: unknown) =>
    request(app.getHttpServer()).post('/agent/word-focus').send({ wordIds })

  it('saves the key words Penny picks for phrases without any, and answers with them', async () => {
    const meet = await addWord('meet hygiene standards')
    const path = await addWord('a clear career path')
    create.mockResolvedValue(
      answer(
        JSON.stringify({
          items: [
            { index: 0, focus: 'meet' },
            { index: 1, focus: 'Clear' },
          ],
        }),
      ),
    )

    const response = await fill([meet.id, path.id])

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      words: [
        { id: meet.id, focus: 'meet' },
        { id: path.id, focus: 'clear' },
      ],
    })
    expect((await database.words.findOneBy({ id: path.id }))?.focus).toBe('clear')
    // The phrases go to the AI as data, with their meanings, numbered from 0.
    const sent = create.mock.calls[0][0]
    expect(sent.system).toContain('the partner word that cannot be swapped')
    expect(sent.messages[0].content).toBe(
      '<phrase index="0">\n<term>meet hygiene standards</term>\n<meaning>meaning of meet hygiene standards</meaning>\n</phrase>\n' +
        '<phrase index="1">\n<term>a clear career path</term>\n<meaning>meaning of a clear career path</meaning>\n</phrase>',
    )
  })

  it('leaves a word without key words when Penny’s are not words of its term', async () => {
    const meet = await addWord('meet hygiene standards')
    create.mockResolvedValue(answer(JSON.stringify({ items: [{ index: 0, focus: 'reach' }] })))

    const response = await fill([meet.id])

    expect(response.body).toEqual({ words: [] })
    expect((await database.words.findOneBy({ id: meet.id }))?.focus).toBeNull()
  })

  it('never asks about single words, words with key words, or other people’s words', async () => {
    const single = await addWord('serendipity')
    const done = await addWord('meet hygiene standards', 'meet')
    const theirs = await database.words.save(
      database.words.create({
        userId: null,
        term: 'a clear career path',
        meaning: 'x',
        example: null,
        ipa: null,
        partOfSpeech: null,
        notes: null,
        focus: null,
        tags: [],
        topicId: null,
      }),
    )

    const response = await fill([single.id, done.id, theirs.id])

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ words: [] })
    expect(create).not.toHaveBeenCalled()
  })

  it('saves nothing when the AI gives no finished answer', async () => {
    const meet = await addWord('meet hygiene standards')
    create.mockResolvedValue(answer('', 'max_tokens'))

    const response = await fill([meet.id])

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ words: [] })
  })

  it.each([
    ['no list', undefined, 'Choose the words (wordIds).'],
    ['an empty list', [], 'Choose at least one word.'],
    ['an id that is not a uuid', ['nope'], 'Each word must be given by its id.'],
    [
      'more than 30 ids',
      Array.from(
        { length: 31 },
        (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      ),
      'Ask about at most 30 words at a time.',
    ],
  ])('answers 400 for %s', async (_description, wordIds, message) => {
    const response = await fill(wordIds)

    expect(response.status).toBe(400)
    expect(response.body.message).toEqual([message])
  })
})
