import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { signUp, startApp, type SignedInAgent } from './test-server'
import { testDatabaseUrl } from './test-database'

/**
 * One user never sees or changes another's topics and words. The unit specs check this
 * against a fake; here every WHERE user_id = … is real SQL.
 */
describe.skipIf(!testDatabaseUrl)('notebook ownership (PostgreSQL)', () => {
  let app: INestApplication
  let ada: SignedInAgent
  let bob: SignedInAgent
  let adaTopicId: string
  let adaWordId: string

  beforeAll(async () => {
    app = await startApp()
    ada = await signUp(app, 'Ada')
    bob = await signUp(app, 'Bob')

    const topic = await ada.post('/api/topics').send({ name: 'Travel' }).expect(201)
    adaTopicId = topic.body.id
    const word = await ada
      .post('/api/words')
      .send({ term: 'itinerary', meaning: 'a plan of a journey', topicId: adaTopicId })
      .expect(201)
    adaWordId = word.body.id
  })

  afterAll(async () => {
    await app?.close()
  })

  it('shows the owner their topic, with its word counted by PostgreSQL', async () => {
    const topics = await ada.get('/api/topics').expect(200)
    expect(topics.body).toEqual([expect.objectContaining({ id: adaTopicId, wordCount: 1 })])
    // userId stays on the server.
    expect(topics.body[0]).not.toHaveProperty('userId')

    const words = await ada.get('/api/words').expect(200)
    expect(words.body.map((word: { id: string }) => word.id)).toEqual([adaWordId])
  })

  it("lists none of another user's topics or words", async () => {
    await bob.get('/api/topics').expect(200, [])
    await bob.get('/api/words').expect(200, [])
    await bob.get('/api/reviews/due').expect(200, [])
  })

  it("answers 404 for another user's topic or word, as if it did not exist", async () => {
    await bob.get(`/api/topics/${adaTopicId}`).expect(404)
    await bob.get(`/api/words/${adaWordId}`).expect(404)
    await bob.patch(`/api/topics/${adaTopicId}`).send({ name: 'Mine now' }).expect(404)
    await bob.patch(`/api/words/${adaWordId}`).send({ meaning: 'changed' }).expect(404)
    await bob.delete(`/api/topics/${adaTopicId}`).expect(404)
    await bob.delete(`/api/words/${adaWordId}`).expect(404)
  })

  it("does not let a word be put in another user's topic", async () => {
    const response = await bob
      .post('/api/words')
      .send({ term: 'sneaky', meaning: 'not to be trusted', topicId: adaTopicId })
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(response.status).toBeLessThan(500)

    const topic = await ada.get(`/api/topics/${adaTopicId}`).expect(200)
    expect(topic.body.wordCount).toBe(1)
  })

  it("does not let answers be recorded on another user's word", async () => {
    await bob
      .post('/api/reviews')
      .send({ answers: [{ wordId: adaWordId, kind: 'choose-meaning', correct: true }] })
      .expect(404)
  })

  it('leaves the owner’s rows as they were', async () => {
    const word = await ada.get(`/api/words/${adaWordId}`).expect(200)
    expect(word.body).toMatchObject({ term: 'itinerary', meaning: 'a plan of a journey' })
    const topic = await ada.get(`/api/topics/${adaTopicId}`).expect(200)
    expect(topic.body.name).toBe('Travel')
  })

  it('answers 401 to a signed-out visitor', async () => {
    await request(app.getHttpServer()).get('/api/topics').expect(401)
    await request(app.getHttpServer()).get('/api/words').expect(401)
  })
})
