import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { ReviewCard } from '../reviews/review-card.entity'
import type { FakeDatabase } from '../testing/fake-database'
import { createTestApp, type TestSession } from '../testing/test-app'

/** A well-formed id that nothing has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'

const TOPIC_NOT_FOUND = {
  statusCode: 404,
  message: 'Topic not found in the library.',
  error: 'Not Found',
}

describe('copying from the library', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession

  /** Sends a request as whoever `session.user` is now. */
  const api = () => request(app.getHttpServer())

  async function createTopic(name: string, color = 'sky'): Promise<Record<string, unknown>> {
    const response = await api().post('/topics').send({ name, color })
    expect(response.status).toBe(201)
    return response.body
  }

  async function createWord(
    topicId: unknown,
    term: string,
    fields: object = {},
  ): Promise<Record<string, unknown>> {
    const response = await api()
      .post('/words')
      .send({ term, meaning: `the meaning of ${term}`, topicId, ...fields })
    expect(response.status).toBe(201)
    return response.body
  }

  async function share(topicId: unknown, details: object = {}): Promise<void> {
    const response = await api().put(`/topics/${topicId}/publication`).send(details)
    expect(response.status).toBe(200)
  }

  /**
   * Signs in as a new sharer, who shares "Travel" (mint, with a description) holding
   * "passport" (with every field filled in) and then "luggage". Then signs in as a new reader.
   */
  async function shareTravel() {
    session.signInAsNewUser('Sharer')
    const topic = await createTopic('Travel', 'mint')
    const passport = await createWord(topic.id, 'passport', {
      example: 'Show your passport.',
      ipa: '/ˈpɑːs.pɔːt/',
      partOfSpeech: 'noun',
      tags: ['travel', 'documents'],
    })
    const luggage = await createWord(topic.id, 'luggage')
    await share(topic.id, { description: 'Words for the airport.', sharedBy: 'Sang' })
    session.signInAsNewUser('Reader')
    return { topic, passport, luggage }
  }

  /** The reader's words, newest first, as GET /words answers. */
  async function myWords(): Promise<Record<string, unknown>[]> {
    const response = await api().get('/words')
    return response.body
  }

  beforeEach(async () => {
    ;({ app, database, session } = await createTestApp())
  })

  afterEach(async () => {
    await app.close()
  })

  describe('POST /library/:id/copy', () => {
    it('makes a private topic of the reader holding copies of every word', async () => {
      const { topic } = await shareTravel()

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.status).toBe(200)
      const copy = response.body.topic
      expect(response.body).toEqual({ topic: expect.any(Object), added: 2, skipped: [] })
      expect(copy).toMatchObject({
        name: 'Travel',
        color: 'mint',
        description: 'Words for the airport.',
        sharedBy: null,
        publishedAt: null,
        wordCount: 2,
      })
      expect(copy.id).not.toBe(topic.id)
      expect(copy).not.toHaveProperty('userId')

      const topics = await api().get('/topics')
      expect(topics.body).toEqual([expect.objectContaining({ id: copy.id, wordCount: 2 })])
    })

    it('copies term, meaning, example, IPA, part of speech and tags, in the same order', async () => {
      const { topic, passport, luggage } = await shareTravel()

      const response = await api().post(`/library/${topic.id}/copy`)

      const words = await myWords()
      expect(words).toEqual([
        expect.objectContaining({ term: 'luggage', topicId: response.body.topic.id }),
        {
          id: expect.any(String),
          term: 'passport',
          meaning: 'the meaning of passport',
          example: 'Show your passport.',
          ipa: '/ˈpɑːs.pɔːt/',
          partOfSpeech: 'noun',
          tags: ['travel', 'documents'],
          topicId: response.body.topic.id,
          createdAt: expect.any(String),
        },
      ])
      const ids = words.map((word) => word.id)
      expect(ids).not.toContain(passport.id)
      expect(ids).not.toContain(luggage.id)
    })

    it('makes copies that later changes by the sharer do not reach', async () => {
      const { topic, passport } = await shareTravel()
      const reader = session.user
      await api().post(`/library/${topic.id}/copy`)

      session.user = database.userRows.find((user) => user.name === 'Sharer')!
      await api().patch(`/words/${passport.id}`).send({ meaning: 'changed' })
      await createWord(topic.id, 'boarding pass')
      session.user = reader

      const meanings = (await myWords()).map((word) => word.meaning)
      expect(meanings).toEqual(['the meaning of luggage', 'the meaning of passport'])
    })

    it('copies no review card: the copies start fresh in spaced repetition', async () => {
      const { topic, passport } = await shareTravel()
      database.reviewCardRows.push(
        Object.assign(new ReviewCard(), { wordId: passport.id, reps: 3, lapses: 1 }),
      )

      await api().post(`/library/${topic.id}/copy`)

      const copyIds = (await myWords()).map((word) => word.id)
      expect(database.reviewCardRows.map((card) => card.wordId)).toEqual([passport.id])
      expect(copyIds).toHaveLength(2)
    })

    it('skips the words the reader already has, whatever their case and spacing', async () => {
      const { topic } = await shareTravel()
      await createWord(null, '  PassPort ')

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.body).toMatchObject({ added: 1, skipped: ['passport'] })
      expect(response.body.topic.wordCount).toBe(1)
      const terms = (await myWords()).map((word) => word.term)
      expect(terms).toEqual(['luggage', 'PassPort'])
    })

    it('names the copy "Travel (2)" when the reader has a "travel", "(3)" after that', async () => {
      const { topic } = await shareTravel()
      await createTopic('travel')

      const first = await api().post(`/library/${topic.id}/copy`)
      expect(first.body.topic.name).toBe('Travel (2)')

      // The words are in the notebook now; a new one in the shared topic makes a third copy.
      session.user = database.userRows.find((user) => user.name === 'Sharer')!
      const reader = database.userRows.find((user) => user.name === 'Reader')!
      await createWord(topic.id, 'customs')
      session.user = reader

      const second = await api().post(`/library/${topic.id}/copy`)
      expect(second.body).toMatchObject({
        topic: { name: 'Travel (3)', wordCount: 1 },
        added: 1,
        skipped: ['passport', 'luggage'],
      })
    })

    it('makes nothing when the reader already has every word', async () => {
      const { topic } = await shareTravel()
      await createWord(null, 'passport')
      await createWord(null, 'luggage')

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ topic: null, added: 0, skipped: ['passport', 'luggage'] })
      expect((await api().get('/topics')).body).toEqual([])
    })

    it('does nothing for the sharer: every word of their own topic is theirs already', async () => {
      const { topic } = await shareTravel()
      session.user = database.userRows.find((user) => user.name === 'Sharer')!

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.body).toEqual({ topic: null, added: 0, skipped: ['passport', 'luggage'] })
      expect((await api().get('/topics')).body).toHaveLength(1)
    })

    it('answers 404 for a private topic, as for one that does not exist', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport')
      session.signInAsNewUser('Reader')

      for (const id of [topic.id, MISSING_ID, 'not-a-uuid']) {
        const response = await api().post(`/library/${id}/copy`)
        expect(response.status).toBe(404)
        expect(response.body).toEqual(TOPIC_NOT_FOUND)
      }
      expect(database.topicRows).toHaveLength(1)
    })

    it('answers 401 to someone who is not signed in, though the library is open to them', async () => {
      const { topic } = await shareTravel()
      session.user = null

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.status).toBe(401)
      expect((await api().get(`/library/${topic.id}`)).status).toBe(200)
      expect(database.topicRows).toHaveLength(1)
    })

    it('saves nothing when a word cannot be saved: it is all one transaction', async () => {
      const { topic } = await shareTravel()
      const save = database.words.save.bind(database.words)
      let saves = 0
      vi.spyOn(database.words, 'save').mockImplementation(async (word) => {
        saves += 1
        if (saves === 2) throw new Error('connection lost')
        return save(word)
      })

      const response = await api().post(`/library/${topic.id}/copy`)

      expect(response.status).toBe(500)
      vi.restoreAllMocks()
      expect(await myWords()).toEqual([])
      expect((await api().get('/topics')).body).toEqual([])
    })
  })

  describe('POST /library/:id/words/:wordId/copy', () => {
    it('copies one word into a topic of the reader', async () => {
      const { topic, passport } = await shareTravel()
      const mine = await createTopic('My trip')

      const response = await api()
        .post(`/library/${topic.id}/words/${passport.id}/copy`)
        .send({ topicId: mine.id })

      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: expect.any(String),
        term: 'passport',
        meaning: 'the meaning of passport',
        example: 'Show your passport.',
        ipa: '/ˈpɑːs.pɔːt/',
        partOfSpeech: 'noun',
        tags: ['travel', 'documents'],
        topicId: mine.id,
        createdAt: expect.any(String),
      })
      expect(response.body.id).not.toBe(passport.id)
      expect(await myWords()).toEqual([response.body])
    })

    it.each([
      ['null', { topicId: null }],
      ['left out', {}],
    ])('puts the word in no topic when topicId is %s', async (_description, body) => {
      const { topic, luggage } = await shareTravel()

      const response = await api().post(`/library/${topic.id}/words/${luggage.id}/copy`).send(body)

      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ term: 'luggage', topicId: null })
    })

    it('answers 409 when the reader already has the term', async () => {
      const { topic, passport } = await shareTravel()
      await createWord(null, 'Passport')

      const response = await api()
        .post(`/library/${topic.id}/words/${passport.id}/copy`)
        .send({ topicId: null })

      expect(response.status).toBe(409)
      expect(response.body.message).toBe('You already have “passport” in your notebook.')
      expect(await myWords()).toHaveLength(1)
    })

    it('answers 400 for a topic that is not the reader’s', async () => {
      const { topic, passport } = await shareTravel()

      for (const topicId of [topic.id, MISSING_ID, 'not-a-uuid']) {
        const response = await api()
          .post(`/library/${topic.id}/words/${passport.id}/copy`)
          .send({ topicId })
        expect(response.status).toBe(400)
        expect(response.body.message).toEqual(['That topic does not exist.'])
      }
      expect(await myWords()).toEqual([])
    })

    it('answers 404 for a word that is not in the shared topic', async () => {
      const { topic } = await shareTravel()
      const reader = session.user
      session.user = database.userRows.find((user) => user.name === 'Sharer')!
      const elsewhere = await createWord(null, 'serendipity')
      session.user = reader

      for (const wordId of [elsewhere.id, MISSING_ID, 'not-a-uuid']) {
        const response = await api()
          .post(`/library/${topic.id}/words/${wordId}/copy`)
          .send({ topicId: null })
        expect(response.status).toBe(404)
        expect(response.body.message).toBe('Word not found in this topic.')
      }
    })

    it('answers 404 once the topic is taken back', async () => {
      const { topic, passport } = await shareTravel()
      const reader = session.user
      session.user = database.userRows.find((user) => user.name === 'Sharer')!
      await api().delete(`/topics/${topic.id}/publication`)
      session.user = reader

      const response = await api()
        .post(`/library/${topic.id}/words/${passport.id}/copy`)
        .send({ topicId: null })

      expect(response.status).toBe(404)
      expect(response.body).toEqual(TOPIC_NOT_FOUND)
    })

    it('answers 401 to someone who is not signed in', async () => {
      const { topic, passport } = await shareTravel()
      session.user = null

      const response = await api()
        .post(`/library/${topic.id}/words/${passport.id}/copy`)
        .send({ topicId: null })

      expect(response.status).toBe(401)
    })
  })
})
