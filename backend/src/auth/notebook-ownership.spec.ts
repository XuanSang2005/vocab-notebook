import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { FakeDatabase } from '../testing/fake-database'
import { createTestApp, type TestSession } from '../testing/test-app'
import type { User } from './user.entity'

/**
 * Each person has their own notebook: the words and topics routes answer only for the
 * signed-in user's rows, everything else is 404 (as if it did not exist), and signed-out
 * people get 401. The library stays open to everyone.
 */
describe('per-user notebooks', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession
  let ada: User
  let bob: User

  const server = () => app.getHttpServer()

  /** Runs `work` as `user`, then signs back in as whoever was signed in before. */
  async function as<T>(user: User | null, work: () => Promise<T>): Promise<T> {
    const before = session.user
    session.user = user
    try {
      return await work()
    } finally {
      session.user = before
    }
  }

  async function createTopic(name: string): Promise<{ id: string }> {
    const response = await request(server()).post('/topics').send({ name })
    expect(response.status).toBe(201)
    return response.body as { id: string }
  }

  async function createWord(term: string, topicId: string | null = null): Promise<{ id: string }> {
    const response = await request(server())
      .post('/words')
      .send({ term, meaning: 'a meaning', topicId })
    expect(response.status).toBe(201)
    return response.body as { id: string }
  }

  beforeEach(async () => {
    ;({ app, database, session } = await createTestApp())
    ada = session.user!
    bob = session.addUser('Bob Builder')
  })

  afterEach(async () => {
    await app.close()
  })

  describe('signed out', () => {
    it.each([
      ['GET', '/words'],
      ['GET', '/words/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'],
      ['POST', '/words'],
      ['PATCH', '/words/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'],
      ['DELETE', '/words/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'],
      ['GET', '/topics'],
      ['POST', '/topics'],
      ['PATCH', '/topics/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'],
      ['DELETE', '/topics/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'],
      ['PUT', '/topics/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b/publication'],
    ])('%s %s answers 401', async (method, url) => {
      session.user = null

      const response = await request(server())[method.toLowerCase() as 'get'](url).send({})

      expect(response.status).toBe(401)
      expect(response.body).toEqual({
        statusCode: 401,
        message: 'Sign in to open your notebook.',
        error: 'Unauthorized',
      })
    })

    it('can still read the library and a shared topic in it', async () => {
      const topic = await createTopic('Travel')
      await createWord('passport', topic.id)
      await request(server()).put(`/topics/${topic.id}/publication`).send({ sharedBy: 'Ada' })
      session.user = null

      const list = await request(server()).get('/library')
      const one = await request(server()).get(`/library/${topic.id}`)

      expect(list.status).toBe(200)
      expect(list.body.map((shared: { name: string }) => shared.name)).toEqual(['Travel'])
      expect(one.status).toBe(200)
      expect(one.body.words.map((word: { term: string }) => word.term)).toEqual(['passport'])
    })
  })

  describe('words', () => {
    it('lists only the signed-in user’s words', async () => {
      await createWord('ada-1')
      await as(bob, () => createWord('bob-1'))
      await createWord('ada-2')

      const mine = await request(server()).get('/words')
      const bobs = await as(bob, () => request(server()).get('/words'))

      expect(mine.body.map((word: { term: string }) => word.term)).toEqual(['ada-2', 'ada-1'])
      expect(bobs.body.map((word: { term: string }) => word.term)).toEqual(['bob-1'])
    })

    it('stores who a word belongs to, but does not send it', async () => {
      const word = await createWord('serendipity')

      expect(database.wordRows[0].userId).toBe(ada.id)
      expect(word).not.toHaveProperty('userId')
    })

    it('answers 404 to another user who reads, changes or deletes a word', async () => {
      const word = await createWord('private')

      await as(bob, async () => {
        const read = await request(server()).get(`/words/${word.id}`)
        const change = await request(server()).patch(`/words/${word.id}`).send({ term: 'mine' })
        const remove = await request(server()).delete(`/words/${word.id}`)

        for (const response of [read, change, remove]) {
          expect(response.status).toBe(404)
          expect(response.body.message).toBe('Word not found.')
        }
      })
      expect(database.wordRows).toHaveLength(1)
      expect(database.wordRows[0].term).toBe('private')
    })

    it('refuses to put a word in another user’s topic', async () => {
      const bobsTopic = await as(bob, () => createTopic('Bob’s'))
      const word = await createWord('mine')

      const created = await request(server())
        .post('/words')
        .send({ term: 'sneaky', meaning: 'a meaning', topicId: bobsTopic.id })
      const moved = await request(server())
        .patch(`/words/${word.id}`)
        .send({ topicId: bobsTopic.id })

      for (const response of [created, moved]) {
        expect(response.status).toBe(400)
        expect(response.body.message).toEqual(['That topic does not exist.'])
      }
      expect(database.wordRows.map((row) => row.topicId)).toEqual([null])
    })

    it('hides the words from before there were accounts', async () => {
      await createWord('mine')
      database.wordRows.push(
        Object.assign(structuredClone(database.wordRows[0]), {
          id: '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b',
          term: 'nobody’s',
          userId: null,
        }),
      )

      const list = await request(server()).get('/words')
      const one = await request(server()).get('/words/3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b')

      expect(list.body.map((word: { term: string }) => word.term)).toEqual(['mine'])
      expect(one.status).toBe(404)
    })
  })

  describe('topics', () => {
    it('lists only the signed-in user’s topics, each counting only its own words', async () => {
      const travel = await createTopic('Travel')
      await createWord('passport', travel.id)
      await as(bob, () => createTopic('Food'))

      const mine = await request(server()).get('/topics')
      const bobs = await as(bob, () => request(server()).get('/topics'))

      expect(mine.body.map((topic: { name: string }) => topic.name)).toEqual(['Travel'])
      expect(mine.body[0].wordCount).toBe(1)
      expect(mine.body[0]).not.toHaveProperty('userId')
      expect(bobs.body.map((topic: { name: string }) => topic.name)).toEqual(['Food'])
    })

    it('lets two users each have a topic with the same name, but not one user twice', async () => {
      await createTopic('Travel')

      const bobs = await as(bob, () => request(server()).post('/topics').send({ name: 'travel' }))
      const again = await request(server()).post('/topics').send({ name: 'TRAVEL' })

      expect(bobs.status).toBe(201)
      expect(again.status).toBe(409)
    })

    it('gives each user’s first topic the first colour', async () => {
      await createTopic('Travel')
      await createTopic('Food')

      const bobs = await as(bob, () => request(server()).post('/topics').send({ name: 'Work' }))

      expect(bobs.body.color).toBe(database.topicRows[0].color)
    })

    it('answers 404 to another user who reads, renames, deletes or shares a topic', async () => {
      const topic = await createTopic('Travel')
      await createWord('passport', topic.id)

      await as(bob, async () => {
        const responses = [
          await request(server()).get(`/topics/${topic.id}`),
          await request(server()).patch(`/topics/${topic.id}`).send({ name: 'Mine' }),
          await request(server()).put(`/topics/${topic.id}/publication`).send({}),
          await request(server()).delete(`/topics/${topic.id}/publication`),
          await request(server()).delete(`/topics/${topic.id}`),
        ]
        for (const response of responses) {
          expect(response.status).toBe(404)
          expect(response.body.message).toBe('Topic not found.')
        }
      })
      expect(database.topicRows).toHaveLength(1)
      expect(database.topicRows[0]).toMatchObject({ name: 'Travel', publishedAt: null })
    })
  })

  describe('the library', () => {
    it('shows the shared topics of every user', async () => {
      const travel = await createTopic('Travel')
      await createWord('passport', travel.id)
      await request(server()).put(`/topics/${travel.id}/publication`).send({})
      await as(bob, async () => {
        const food = await createTopic('Food')
        await createWord('bread', food.id)
        await request(server()).put(`/topics/${food.id}/publication`).send({})
      })

      const response = await request(server()).get('/library')

      expect(response.body.map((topic: { name: string }) => topic.name).sort()).toEqual([
        'Food',
        'Travel',
      ])
    })

    it('does not show a shared topic that belongs to nobody yet', async () => {
      const travel = await createTopic('Travel')
      await createWord('passport', travel.id)
      await request(server()).put(`/topics/${travel.id}/publication`).send({})
      database.topicRows[0].userId = null

      const list = await request(server()).get('/library')
      const one = await request(server()).get(`/library/${travel.id}`)

      expect(list.body).toEqual([])
      expect(one.status).toBe(404)
    })
  })
})
