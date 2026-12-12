import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { type FakeDatabase, UUID_SHAPE } from '../testing/fake-database'
import { createTestApp } from '../testing/test-app'

/** A well-formed id that no topic has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'
const MALFORMED_ID = 'not-a-uuid'

const COLOR_MESSAGE = 'Colour must be one of: peach, butter, mint, sky, lilac, rose.'

/**
 * One field with a value that breaks one rule, and the message that must come back.
 * Every case is tried on both POST and PATCH.
 */
const brokenFields: Array<[description: string, field: object, message: string]> = [
  ['name is not text', { name: 123 }, 'Name must be text.'],
  ['name is empty', { name: '' }, 'Name must not be empty.'],
  ['name is only spaces', { name: '   ' }, 'Name must not be empty.'],
  [
    'name is longer than 40 characters',
    { name: 'a'.repeat(41) },
    'Name must be at most 40 characters.',
  ],
  ['color is not one of the six', { color: 'green' }, COLOR_MESSAGE],
  ['color is in capitals', { color: 'Peach' }, COLOR_MESSAGE],
  ['color is not text', { color: 3 }, COLOR_MESSAGE],
  ['color is null', { color: null }, COLOR_MESSAGE],
]

describe('topics API', () => {
  let app: INestApplication
  let database: FakeDatabase

  /** Creates a topic through the API and returns it as the API sent it back. */
  async function createTopic(fields: object): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer()).post('/topics').send(fields)
    expect(response.status).toBe(201)
    return response.body
  }

  /** Creates a word through the API, in the topic with this id (null for no topic). */
  async function createWord(term: string, topicId: unknown): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer())
      .post('/words')
      .send({ term, meaning: 'a meaning', topicId })
    expect(response.status).toBe(201)
    return response.body
  }

  /** The names of all topics, in the order GET /topics lists them. */
  async function listNames(): Promise<string[]> {
    const response = await request(app.getHttpServer()).get('/topics')
    return response.body.map((topic: { name: string }) => topic.name)
  }

  beforeEach(async () => {
    const testApp = await createTestApp()
    app = testApp.app
    database = testApp.database
  })

  afterEach(async () => {
    await app.close()
  })

  describe('GET /topics', () => {
    it('answers with an empty list when there are no topics', async () => {
      const response = await request(app.getHttpServer()).get('/topics')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
    })

    it('lists the topics from A to Z, ignoring case', async () => {
      await createTopic({ name: 'cooking' })
      await createTopic({ name: 'Travel' })
      await createTopic({ name: 'animals' })
      await createTopic({ name: 'Business' })

      const response = await request(app.getHttpServer()).get('/topics')

      expect(response.status).toBe(200)
      const names = response.body.map((topic: { name: string }) => topic.name)
      expect(names).toEqual(['animals', 'Business', 'cooking', 'Travel'])
    })

    it('says how many words each topic has', async () => {
      const travel = await createTopic({ name: 'Travel' })
      const food = await createTopic({ name: 'Food' })
      await createWord('passport', travel.id)
      await createWord('luggage', travel.id)
      await createWord('serendipity', null)

      const response = await request(app.getHttpServer()).get('/topics')

      expect(response.body).toEqual([
        { ...food, wordCount: 0 },
        { ...travel, wordCount: 2 },
      ])
    })

    it('counts only the words that are in the topic now', async () => {
      const travel = await createTopic({ name: 'Travel' })
      const food = await createTopic({ name: 'Food' })
      const moved = await createWord('picnic', travel.id)
      const deleted = await createWord('luggage', travel.id)
      await createWord('passport', travel.id)

      await request(app.getHttpServer()).patch(`/words/${moved.id}`).send({ topicId: food.id })
      await request(app.getHttpServer()).delete(`/words/${deleted.id}`)

      const response = await request(app.getHttpServer()).get('/topics')
      expect(response.body).toEqual([
        { ...food, wordCount: 1 },
        { ...travel, wordCount: 1 },
      ])
    })
  })

  describe('GET /topics/:id', () => {
    it('answers with the topic and how many words it has', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer()).get(`/topics/${topic.id}`)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...topic, wordCount: 1 })
    })
  })

  describe('POST /topics', () => {
    it('creates a topic and answers 201 with it', async () => {
      const response = await request(app.getHttpServer())
        .post('/topics')
        .send({ name: 'Travel', color: 'sky' })

      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: expect.stringMatching(UUID_SHAPE),
        name: 'Travel',
        color: 'sky',
        // A new topic is private: not in the library.
        description: null,
        sharedBy: null,
        publishedAt: null,
        wordCount: 0,
        createdAt: expect.any(String),
      })
      // createdAt is an ISO 8601 timestamp.
      const createdAt = response.body.createdAt as string
      expect(new Date(createdAt).toISOString()).toBe(createdAt)
    })

    it('stores the topic, so it can be read back', async () => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer()).get('/topics')

      expect(response.body).toEqual([topic])
    })

    it('trims the name', async () => {
      const topic = await createTopic({ name: '  Phrasal verbs \n' })

      expect(topic.name).toBe('Phrasal verbs')
    })

    it('gives new topics the six colours in turn when none is chosen', async () => {
      const colors: unknown[] = []
      for (const name of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
        const topic = await createTopic({ name })
        colors.push(topic.color)
      }

      expect(colors).toEqual([
        'peach',
        'butter',
        'mint',
        'sky',
        'lilac',
        'rose',
        // After the sixth, the colours start again.
        'peach',
        'butter',
      ])
    })

    it('keeps the colour the user chose', async () => {
      // Left to the server, the first topic would be peach.
      const topic = await createTopic({ name: 'Travel', color: 'lilac' })

      expect(topic.color).toBe('lilac')
    })

    it('accepts a name of exactly 40 characters', async () => {
      const topic = await createTopic({ name: 'a'.repeat(40) })

      expect(topic.name).toBe('a'.repeat(40))
    })

    it('counts an emoji as one character, as the database does', async () => {
      // 40 characters for PostgreSQL, although JavaScript's .length says 80.
      await createTopic({ name: '🙂'.repeat(40) })

      // "❤️" is two characters for PostgreSQL (a heart and a colour marker): 41 in all.
      const response = await request(app.getHttpServer())
        .post('/topics')
        .send({ name: 'a'.repeat(39) + '❤️' })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['Name must be at most 40 characters.'])
    })

    it.each(brokenFields)('answers 400 when %s', async (_description, field, message) => {
      const response = await request(app.getHttpServer())
        .post('/topics')
        .send({ name: 'Travel', color: 'sky', ...field })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
      // Nothing was stored.
      expect(await listNames()).toEqual([])
    })

    it.each([
      ['name is left out', { color: 'sky' }],
      ['name is null', { name: null, color: 'sky' }],
    ])('answers 400 when %s', async (_description, body) => {
      const response = await request(app.getHttpServer()).post('/topics').send(body)

      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        statusCode: 400,
        message: ['Name is required.'],
        error: 'Bad Request',
      })
    })

    it('reports every field that is wrong, one message each', async () => {
      const response = await request(app.getHttpServer())
        .post('/topics')
        .send({ name: '', color: 'green' })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['Name must not be empty.', COLOR_MESSAGE])
    })

    it('answers 400 for a field it does not know', async () => {
      const response = await request(app.getHttpServer())
        .post('/topics')
        .send({ name: 'Travel', wordCount: 5 })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        statusCode: 400,
        message: ['property wordCount should not exist'],
        error: 'Bad Request',
      })
    })

    it.each([
      ['the same name', 'Travel'],
      ['the same name in other capitals', 'tRAVEL'],
      ['the same name with spaces around it', '  travel  '],
    ])('answers 409 when another topic has %s', async (_description, name) => {
      await createTopic({ name: 'Travel' })

      const response = await request(app.getHttpServer()).post('/topics').send({ name })

      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        statusCode: 409,
        // The name is spelled as the existing topic spells it.
        message: 'You already have a topic called “Travel”.',
        error: 'Conflict',
      })
      // Nothing was stored.
      expect(await listNames()).toEqual(['Travel'])
    })

    it('answers 409 when the database refuses a name the service did not see', async () => {
      await createTopic({ name: 'Travel' })
      // As if another request stored "Travel" just after this one looked at the list of topics.
      vi.spyOn(database.topics, 'find').mockResolvedValueOnce([])

      const response = await request(app.getHttpServer()).post('/topics').send({ name: 'travel' })

      expect(response.status).toBe(409)
      expect(response.body.message).toBe('You already have a topic called “travel”.')
    })
  })

  describe('PATCH /topics/:id', () => {
    it('changes only the name when only the name is sent', async () => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ name: '  Holidays ' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...topic, name: 'Holidays' })
      // The change was stored, not only sent back.
      const stored = await request(app.getHttpServer()).get(`/topics/${topic.id}`)
      expect(stored.body).toEqual(response.body)
    })

    it('changes only the colour when only the colour is sent', async () => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ color: 'rose' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...topic, color: 'rose' })
    })

    it('changes nothing when the body is empty', async () => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer()).patch(`/topics/${topic.id}`).send({})

      expect(response.status).toBe(200)
      expect(response.body).toEqual(topic)
    })

    it('answers with how many words the topic has', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)
      await createWord('luggage', topic.id)

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ name: 'Holidays' })

      expect(response.body.wordCount).toBe(2)
    })

    it.each([
      ...brokenFields,
      // On POST a null name is "required"; here the field exists, so it is "not text".
      ['name is null', { name: null }, 'Name must be text.'],
    ])('answers 400 when %s', async (_description, field, message) => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer()).patch(`/topics/${topic.id}`).send(field)

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
      // The topic was not changed.
      const stored = await request(app.getHttpServer()).get(`/topics/${topic.id}`)
      expect(stored.body).toEqual(topic)
    })

    it('answers 400 for a field it does not know', async () => {
      const topic = await createTopic({ name: 'Travel' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ id: MISSING_ID })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['property id should not exist'])
    })

    it('answers 409 when another topic has the new name, ignoring case', async () => {
      await createTopic({ name: 'Travel' })
      const food = await createTopic({ name: 'Food' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${food.id}`)
        .send({ name: 'TRAVEL' })

      expect(response.status).toBe(409)
      expect(response.body).toEqual({
        statusCode: 409,
        message: 'You already have a topic called “Travel”.',
        error: 'Conflict',
      })
      // The topic was not renamed.
      expect(await listNames()).toEqual(['Food', 'Travel'])
    })

    it('lets a topic keep its own name in other capitals', async () => {
      const topic = await createTopic({ name: 'travel' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ name: 'Travel' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...topic, name: 'Travel' })
    })

    it('lets a topic be saved again with the name it already has', async () => {
      const topic = await createTopic({ name: 'Travel', color: 'sky' })

      const response = await request(app.getHttpServer())
        .patch(`/topics/${topic.id}`)
        .send({ name: 'Travel', color: 'mint' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...topic, color: 'mint' })
    })
  })

  describe('DELETE /topics/:id', () => {
    it('deletes the topic and answers 204 with no body', async () => {
      const kept = await createTopic({ name: 'Food' })
      const deleted = await createTopic({ name: 'Travel' })

      const response = await request(app.getHttpServer()).delete(`/topics/${deleted.id}`)

      expect(response.status).toBe(204)
      expect(response.text).toBe('')
      const after = await request(app.getHttpServer()).get(`/topics/${deleted.id}`)
      expect(after.status).toBe(404)
      const list = await request(app.getHttpServer()).get('/topics')
      expect(list.body).toEqual([kept])
    })

    it('keeps the words of the topic, without a topic', async () => {
      const travel = await createTopic({ name: 'Travel' })
      const food = await createTopic({ name: 'Food' })
      const passport = await createWord('passport', travel.id)
      const luggage = await createWord('luggage', travel.id)
      const picnic = await createWord('picnic', food.id)

      const response = await request(app.getHttpServer()).delete(`/topics/${travel.id}`)

      expect(response.status).toBe(204)
      const words = await request(app.getHttpServer()).get('/words')
      // Newest first. Only the words of the deleted topic lost their topic.
      expect(words.body).toEqual([
        picnic,
        { ...luggage, topicId: null },
        { ...passport, topicId: null },
      ])
    })

    it('frees the name for a new topic', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await request(app.getHttpServer()).delete(`/topics/${topic.id}`)

      const response = await request(app.getHttpServer()).post('/topics').send({ name: 'travel' })

      expect(response.status).toBe(201)
    })
  })

  describe('PUT /topics/:id/publication', () => {
    it('shares the topic: answers with it, now with a sharing date', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: 'Words for the airport.', sharedBy: 'Sang' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        ...topic,
        description: 'Words for the airport.',
        sharedBy: 'Sang',
        publishedAt: expect.any(String),
        wordCount: 1,
      })
      // publishedAt is an ISO 8601 timestamp.
      const publishedAt = response.body.publishedAt as string
      expect(new Date(publishedAt).toISOString()).toBe(publishedAt)
      const stored = await request(app.getHttpServer()).get(`/topics/${topic.id}`)
      expect(stored.body).toEqual(response.body)
    })

    it('needs no description and no name', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({})

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ description: null, sharedBy: null })
      expect(response.body.publishedAt).toEqual(expect.any(String))
    })

    it('trims the texts, and stores an empty one as null', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: '  Words for the airport.  ', sharedBy: '   ' })

      expect(response.body).toMatchObject({
        description: 'Words for the airport.',
        sharedBy: null,
      })
    })

    it('changes the details of a shared topic and keeps its first sharing date', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)
      const first = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: 'Old text.', sharedBy: 'Sang' })

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: 'New text.' })

      expect(response.status).toBe(200)
      // A PUT replaces: the name that was left out is cleared.
      expect(response.body).toEqual({ ...first.body, description: 'New text.', sharedBy: null })
    })

    it('refuses a topic without words', async () => {
      const topic = await createTopic({ name: 'Travel' })

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({})

      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        statusCode: 400,
        message: ['Add a word to this topic before sharing it.'],
        error: 'Bad Request',
      })
      const stored = await request(app.getHttpServer()).get(`/topics/${topic.id}`)
      expect(stored.body.publishedAt).toBeNull()
    })

    it.each([
      ['description is not text', { description: 5 }, 'Description must be text.'],
      [
        'description is longer than 200 characters',
        { description: 'a'.repeat(201) },
        'Description must be at most 200 characters.',
      ],
      ['sharedBy is not text', { sharedBy: ['Sang'] }, 'Your name must be text.'],
      [
        'sharedBy is longer than 40 characters',
        { sharedBy: 'a'.repeat(41) },
        'Your name must be at most 40 characters.',
      ],
      [
        'a field is unknown',
        { publishedAt: '2020-01-01' },
        'property publishedAt should not exist',
      ],
    ])('answers 400 when %s, and shares nothing', async (_description, body, message) => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send(body)

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
      const stored = await request(app.getHttpServer()).get(`/topics/${topic.id}`)
      expect(stored.body.publishedAt).toBeNull()
    })

    it('accepts a description of exactly 200 characters', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)

      const response = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: 'a'.repeat(200) })

      expect(response.status).toBe(200)
    })
  })

  describe('DELETE /topics/:id/publication', () => {
    it('takes the topic out of the library and keeps the rest of it', async () => {
      const topic = await createTopic({ name: 'Travel' })
      await createWord('passport', topic.id)
      const shared = await request(app.getHttpServer())
        .put(`/topics/${topic.id}/publication`)
        .send({ description: 'Words for the airport.', sharedBy: 'Sang' })

      const response = await request(app.getHttpServer()).delete(`/topics/${topic.id}/publication`)

      expect(response.status).toBe(200)
      // The description and the name stay, for the next time the topic is shared.
      expect(response.body).toEqual({ ...shared.body, publishedAt: null })
      const words = await request(app.getHttpServer()).get('/words')
      expect(words.body).toHaveLength(1)
    })

    it('leaves a private topic as it is', async () => {
      const topic = await createTopic({ name: 'Travel' })

      const response = await request(app.getHttpServer()).delete(`/topics/${topic.id}/publication`)

      expect(response.status).toBe(200)
      expect(response.body).toEqual(topic)
    })
  })

  describe.each([
    ['an id no topic has', MISSING_ID],
    ['an id that is not a uuid', MALFORMED_ID],
  ])('with %s', (_description, id) => {
    const notFound = { statusCode: 404, message: 'Topic not found.', error: 'Not Found' }

    beforeEach(async () => {
      // Another topic exists, so "not found" is about this id and not an empty table.
      await createTopic({ name: 'Travel' })
    })

    it('GET answers 404', async () => {
      const response = await request(app.getHttpServer()).get(`/topics/${id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('PATCH answers 404', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/topics/${id}`)
        .send({ name: 'Changed' })

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('PUT publication answers 404', async () => {
      const response = await request(app.getHttpServer()).put(`/topics/${id}/publication`).send({})

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('DELETE publication answers 404', async () => {
      const response = await request(app.getHttpServer()).delete(`/topics/${id}/publication`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('DELETE answers 404 and deletes nothing', async () => {
      const response = await request(app.getHttpServer()).delete(`/topics/${id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
      expect(await listNames()).toEqual(['Travel'])
    })
  })
})
