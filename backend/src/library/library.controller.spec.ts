import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { createTestApp } from '../testing/test-app'

/** A well-formed id that no topic has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'
const MALFORMED_ID = 'not-a-uuid'

const NOT_FOUND = {
  statusCode: 404,
  message: 'Topic not found in the library.',
  error: 'Not Found',
}

describe('library API', () => {
  let app: INestApplication

  /** Creates a topic through the API and returns it as the API sent it back. */
  async function createTopic(name: string, color = 'sky'): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer()).post('/topics').send({ name, color })
    expect(response.status).toBe(201)
    return response.body
  }

  /** Creates a word through the API, in the topic with this id (null for no topic). */
  async function createWord(
    topicId: unknown,
    term: string,
    fields: object = {},
  ): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer())
      .post('/words')
      .send({ term, meaning: `the meaning of ${term}`, topicId, ...fields })
    expect(response.status).toBe(201)
    return response.body
  }

  /** Shares a topic in the library and returns it as the API sent it back. */
  async function share(topicId: unknown, details: object = {}): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer())
      .put(`/topics/${topicId}/publication`)
      .send(details)
    expect(response.status).toBe(200)
    return response.body
  }

  /** The names in the library, in the order GET /library lists them. */
  async function listNames(): Promise<string[]> {
    const response = await request(app.getHttpServer()).get('/library')
    return response.body.map((topic: { name: string }) => topic.name)
  }

  beforeEach(async () => {
    app = (await createTestApp()).app
  })

  afterEach(async () => {
    await app.close()
  })

  describe('GET /library', () => {
    it('answers with an empty list when nothing is shared', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport')

      const response = await request(app.getHttpServer()).get('/library')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
    })

    it('lists a shared topic with its public details and its newest terms', async () => {
      const topic = await createTopic('Travel', 'mint')
      await createWord(topic.id, 'passport')
      await createWord(topic.id, 'luggage')
      const shared = await share(topic.id, {
        description: 'Words for the airport.',
        sharedBy: 'Sang',
      })

      const response = await request(app.getHttpServer()).get('/library')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([
        {
          id: topic.id,
          name: 'Travel',
          color: 'mint',
          description: 'Words for the airport.',
          sharedBy: 'Sang',
          wordCount: 2,
          publishedAt: shared.publishedAt,
          // Newest first.
          preview: ['luggage', 'passport'],
        },
      ])
    })

    it('leaves out the topics that are private', async () => {
      const travel = await createTopic('Travel')
      const food = await createTopic('Food')
      await createWord(travel.id, 'passport')
      await createWord(food.id, 'picnic')
      await share(food.id)

      expect(await listNames()).toEqual(['Food'])
    })

    it('puts the most recently shared topic first', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      try {
        const names = ['Travel', 'Food', 'Animals']
        for (const [index, name] of names.entries()) {
          const topic = await createTopic(name)
          await createWord(topic.id, `word-${index}`)
          vi.setSystemTime(new Date(Date.UTC(2026, 5, 1 + index)))
          await share(topic.id)
        }

        expect(await listNames()).toEqual(['Animals', 'Food', 'Travel'])
      } finally {
        vi.useRealTimers()
      }
    })

    it('previews at most four terms, from this topic only', async () => {
      const travel = await createTopic('Travel')
      const food = await createTopic('Food')
      for (const term of ['one', 'two', 'three', 'four', 'five']) {
        await createWord(travel.id, term)
      }
      await createWord(food.id, 'picnic')
      await createWord(null, 'serendipity')
      await share(travel.id)

      const response = await request(app.getHttpServer()).get('/library')

      expect(response.body[0].preview).toEqual(['five', 'four', 'three', 'two'])
      expect(response.body[0].wordCount).toBe(5)
    })

    it('no longer lists a topic that was taken back or deleted', async () => {
      const travel = await createTopic('Travel')
      const food = await createTopic('Food')
      await createWord(travel.id, 'passport')
      await createWord(food.id, 'picnic')
      await share(travel.id)
      await share(food.id)

      await request(app.getHttpServer()).delete(`/topics/${travel.id}/publication`)
      await request(app.getHttpServer()).delete(`/topics/${food.id}`)

      expect(await listNames()).toEqual([])
    })
  })

  describe('GET /library/:id', () => {
    it('answers with the shared topic and all its words, newest first', async () => {
      const topic = await createTopic('Travel', 'mint')
      const passport = await createWord(topic.id, 'passport', {
        example: 'Show your passport.',
        tags: ['travel'],
      })
      const luggage = await createWord(topic.id, 'luggage')
      await createWord(null, 'serendipity')
      const shared = await share(topic.id, { description: 'Words for the airport.' })

      const response = await request(app.getHttpServer()).get(`/library/${topic.id}`)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: topic.id,
        name: 'Travel',
        color: 'mint',
        description: 'Words for the airport.',
        sharedBy: null,
        wordCount: 2,
        publishedAt: shared.publishedAt,
        words: [
          {
            id: luggage.id,
            term: 'luggage',
            meaning: 'the meaning of luggage',
            example: null,
            tags: [],
          },
          {
            id: passport.id,
            term: 'passport',
            meaning: 'the meaning of passport',
            example: 'Show your passport.',
            tags: ['travel'],
          },
        ],
      })
    })

    it('shows the topic as it is now: a word added after sharing is there', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport')
      await share(topic.id)
      await createWord(topic.id, 'luggage')

      const response = await request(app.getHttpServer()).get(`/library/${topic.id}`)

      const terms = response.body.words.map((word: { term: string }) => word.term)
      expect(terms).toEqual(['luggage', 'passport'])
    })

    it('never shows the notes of a word: they are personal', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport', { notes: 'Mine alone: my own mnemonic.' })
      await share(topic.id)

      const response = await request(app.getHttpServer()).get(`/library/${topic.id}`)

      expect(response.body.words[0]).not.toHaveProperty('notes')
      expect(JSON.stringify(response.body)).not.toContain('Mine alone')
    })

    it('answers 404 for a private topic, the same as for one that does not exist', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport')

      const response = await request(app.getHttpServer()).get(`/library/${topic.id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(NOT_FOUND)
    })

    it('answers 404 once the topic is taken back', async () => {
      const topic = await createTopic('Travel')
      await createWord(topic.id, 'passport')
      await share(topic.id)
      await request(app.getHttpServer()).delete(`/topics/${topic.id}/publication`)

      const response = await request(app.getHttpServer()).get(`/library/${topic.id}`)

      expect(response.status).toBe(404)
    })

    it.each([
      ['an id no topic has', MISSING_ID],
      ['an id that is not a uuid', MALFORMED_ID],
    ])('answers 404 for %s', async (_description, id) => {
      const response = await request(app.getHttpServer()).get(`/library/${id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(NOT_FOUND)
    })
  })
})
