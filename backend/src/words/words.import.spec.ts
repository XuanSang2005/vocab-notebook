import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { FakeDatabase } from '../testing/fake-database'
import { createTestApp, type TestSession } from '../testing/test-app'

/** A well-formed id that no topic has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'

describe('POST /words/import', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession

  beforeEach(async () => {
    const testApp = await createTestApp()
    app = testApp.app
    database = testApp.database
    session = testApp.session
  })

  afterEach(async () => {
    await app.close()
  })

  const importWords = (body: object) =>
    request(app.getHttpServer()).post('/words/import').send(body)

  /** Creates a topic through the API and returns its id. */
  async function createTopic(name: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/topics').send({ name })
    expect(response.status).toBe(201)
    return response.body.id
  }

  /** Creates one word through the API. */
  async function createWord(term: string, topicId: string | null = null): Promise<void> {
    const response = await request(app.getHttpServer())
      .post('/words')
      .send({ term, meaning: `the meaning of ${term}`, topicId })
    expect(response.status).toBe(201)
  }

  /** The user's words as the API lists them, newest first. */
  async function listWords(): Promise<Array<Record<string, unknown>>> {
    const response = await request(app.getHttpServer()).get('/words')
    return response.body
  }

  it('adds every word to the topic and answers 201 with how many', async () => {
    const travel = await createTopic('Travel')

    const response = await importWords({
      topicId: travel,
      words: [
        {
          term: '  passport ',
          meaning: 'a travel document',
          example: 'Show your passport.',
          ipa: '/ˈpɑːs.pɔːt/',
          partOfSpeech: 'Noun',
          tags: ['#Travel', 'B1'],
          notes: 'From the airport.',
        },
        { term: 'luggage', meaning: 'bags for a trip' },
      ],
    })

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ created: 2, skipped: [] })
    const words = await listWords()
    expect(words).toHaveLength(2)
    expect(words[0]).toMatchObject({
      term: 'passport',
      meaning: 'a travel document',
      example: 'Show your passport.',
      ipa: '/ˈpɑːs.pɔːt/',
      partOfSpeech: 'noun',
      tags: ['travel', 'b1'],
      notes: 'From the airport.',
      topicId: travel,
    })
    expect(words[1]).toMatchObject({
      term: 'luggage',
      example: null,
      ipa: null,
      partOfSpeech: null,
      notes: null,
      tags: [],
      topicId: travel,
    })
  })

  it('lists the imported words in the order they were sent', async () => {
    await importWords({
      words: ['first', 'second', 'third'].map((term) => ({ term, meaning: 'm' })),
    })

    const terms = (await listWords()).map((word) => word.term)
    expect(terms).toEqual(['first', 'second', 'third'])
  })

  it('takes 500 words filled to every limit in one request', async () => {
    // Vietnamese letters take two or three bytes each: about 2 MB in all.
    const words = Array.from({ length: 500 }, (_, i) => ({
      term: `${i}`.padEnd(80, 'ạ'),
      meaning: 'ờ'.repeat(500),
      example: 'ễ'.repeat(500),
      ipa: 'ə'.repeat(80),
      notes: 'ữ'.repeat(1000),
      tags: Array.from({ length: 8 }, (_, t) => `t${t}`.padEnd(24, 'x')),
    }))

    const response = await importWords({ words })

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ created: 500, skipped: [] })
  })

  it.each([
    ['left out', {}],
    ['null', { topicId: null }],
  ])('puts the words in no topic when topicId is %s', async (_description, destination) => {
    const response = await importWords({ ...destination, words: [{ term: 'a', meaning: 'b' }] })

    expect(response.status).toBe(201)
    expect((await listWords())[0].topicId).toBeNull()
  })

  it('skips a term the user already has in that topic, apart from case and spacing', async () => {
    const travel = await createTopic('Travel')
    await createWord('Passport', travel)

    const response = await importWords({
      topicId: travel,
      words: [
        { term: '  PASSPORT ', meaning: 'again' },
        { term: 'luggage', meaning: 'bags' },
      ],
    })

    expect(response.body).toEqual({
      created: 1,
      skipped: [{ term: 'PASSPORT', reason: 'Already in this topic.' }],
    })
    expect(await listWords()).toHaveLength(2)
  })

  it('adds a term the user has only in another topic', async () => {
    const travel = await createTopic('Travel')
    const food = await createTopic('Food')
    await createWord('menu', food)

    const response = await importWords({ topicId: travel, words: [{ term: 'menu', meaning: 'm' }] })

    expect(response.body).toEqual({ created: 1, skipped: [] })
  })

  it('skips a term already among the words without a topic, when importing there', async () => {
    await createWord('menu')

    const response = await importWords({ topicId: null, words: [{ term: 'Menu', meaning: 'm' }] })

    expect(response.body).toEqual({
      created: 0,
      skipped: [{ term: 'Menu', reason: 'Already among your words without a topic.' }],
    })
  })

  it('adds a term that comes twice only once', async () => {
    const response = await importWords({
      words: [
        { term: 'ice cream', meaning: 'first' },
        { term: 'Ice  Cream', meaning: 'second' },
      ],
    })

    expect(response.body).toEqual({
      created: 1,
      skipped: [{ term: 'Ice  Cream', reason: 'Appears more than once in the import.' }],
    })
    expect((await listWords())[0].meaning).toBe('first')
  })

  it('does not look at the words of other users', async () => {
    session.signInAsNewUser('Bob')
    await createWord('passport')
    session.signInAsNewUser('Carol')

    const response = await importWords({ words: [{ term: 'passport', meaning: 'm' }] })

    expect(response.body).toEqual({ created: 1, skipped: [] })
  })

  it('adds nothing when one word breaks a rule, and says which', async () => {
    await createWord('kept')

    const response = await importWords({
      words: [
        { term: 'fine', meaning: 'ok' },
        { term: 'a'.repeat(81), meaning: 'too long' },
      ],
    })

    expect(response.status).toBe(400)
    expect(response.body.message).toEqual(['words.1.Term must be at most 80 characters.'])
    expect((await listWords()).map((word) => word.term)).toEqual(['kept'])
  })

  it('adds nothing when saving fails half-way', async () => {
    await createWord('kept')
    const save = database.words.save.bind(database.words)
    let saved = 0
    database.words.save = (async (words: Parameters<typeof save>[0]) => {
      const list = Array.isArray(words) ? words : [words]
      for (const word of list) {
        if (saved++ === 1) throw new Error('the database went away')
        await save(word)
      }
      return words
    }) as typeof database.words.save

    const response = await importWords({
      words: [
        { term: 'one', meaning: 'm' },
        { term: 'two', meaning: 'm' },
      ],
    })

    expect(response.status).toBe(500)
    expect(database.wordRows.map((word) => word.term)).toEqual(['kept'])
  })

  it.each([
    ['words is left out', {}, 'Words must be a list.'],
    ['words is not a list', { words: 'passport' }, 'Words must be a list.'],
    ['words is empty', { words: [] }, 'There are no words to import.'],
    [
      'there are more than 500 words',
      { words: Array.from({ length: 501 }, (_, i) => ({ term: `w${i}`, meaning: 'm' })) },
      'An import can hold at most 500 words.',
    ],
    ['a word has no meaning', { words: [{ term: 'passport' }] }, 'words.0.Meaning is required.'],
    [
      'a word has its own topicId',
      { words: [{ term: 'passport', meaning: 'm', topicId: MISSING_ID }] },
      'words.0.property topicId should not exist',
    ],
    ['topicId is not a uuid', { topicId: 'travel', words: [] }, 'That topic does not exist.'],
  ])('answers 400 when %s', async (_description, body, message) => {
    const response = await importWords(body)

    expect(response.status).toBe(400)
    expect(response.body.message).toContain(message)
  })

  it('answers 400 when the topic is not one of the user’s', async () => {
    const travel = await createTopic('Travel')
    session.signInAsNewUser('Bob')

    const response = await importWords({ topicId: travel, words: [{ term: 'a', meaning: 'b' }] })

    expect(response.status).toBe(400)
    expect(response.body.message).toEqual(['That topic does not exist.'])
    expect(await listWords()).toEqual([])
  })

  it('answers 400 for a topic id no topic has', async () => {
    const response = await importWords({
      topicId: MISSING_ID,
      words: [{ term: 'a', meaning: 'b' }],
    })

    expect(response.status).toBe(400)
    expect(response.body.message).toEqual(['That topic does not exist.'])
  })

  it('answers 401 to a visitor who is not signed in', async () => {
    session.user = null

    const response = await importWords({ words: [{ term: 'a', meaning: 'b' }] })

    expect(response.status).toBe(401)
  })
})
