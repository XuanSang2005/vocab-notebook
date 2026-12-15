import { randomUUID } from 'node:crypto'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { ReviewCard } from './review-card.entity'
import { ReviewLog } from './review-log.entity'
import { ReviewClock, ReviewScheduler } from './review-scheduler'
import { ReviewsController } from './reviews.controller'
import { REVIEW_MESSAGES } from './reviews.rules'
import { ReviewsService } from './reviews.service'

const MINUTE = 60_000

/**
 * Which word the learner picked when they answered wrongly (`chosenWordId`), the start of
 * spotting the pairs of words they mix up.
 */
describe('reviews API: the word picked by mistake', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession
  let now: Date

  beforeEach(async () => {
    database = new FakeDatabase()
    session = createTestSession(database)
    now = new Date(2026, 2, 10, 12, 0, 0)
    const moduleRef = await Test.createTestingModule({
      controllers: [ReviewsController],
      providers: [
        ...session.providers,
        ReviewsService,
        ReviewScheduler,
        { provide: ReviewClock, useValue: { now: () => new Date(now) } },
        { provide: getRepositoryToken(Word), useValue: database.words },
        { provide: getRepositoryToken(ReviewCard), useValue: database.reviewCards },
        { provide: getRepositoryToken(ReviewLog), useValue: database.reviewLogs },
        { provide: DataSource, useValue: database },
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  async function addWord(term: string, userId: string = session.user!.id): Promise<Word> {
    return database.words.save(
      database.words.create({
        userId,
        term,
        meaning: `the meaning of ${term}`,
        example: null,
        tags: [],
        topicId: null,
      }),
    )
  }

  const postAnswers = (answers: unknown) =>
    request(app.getHttpServer()).post('/reviews').send({ answers })

  const answeredAt = () => new Date(now.getTime() - MINUTE).toISOString()

  it('keeps the word picked by mistake with the wrong answer', async () => {
    const effect = await addWord('effect')
    const affect = await addWord('affect')

    const response = await postAnswers([
      { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: affect.id },
    ])

    expect(response.status).toBe(201)
    expect(database.reviewLogRows).toHaveLength(1)
    expect(database.reviewLogRows[0]).toMatchObject({ wordId: effect.id, chosenWordId: affect.id })
  })

  it('stores null when an answer has no pick, as older clients send it', async () => {
    const effect = await addWord('effect')

    const response = await postAnswers([
      { wordId: effect.id, kind: 'type-term', correct: false, answeredAt: answeredAt() },
      { wordId: effect.id, kind: 'choose-term', correct: true, chosenWordId: null },
    ])

    expect(response.status).toBe(201)
    expect(database.reviewLogRows.map((log) => log.chosenWordId)).toEqual([null, null])
  })

  it('forgets a pick that says nothing about a mix-up', async () => {
    const effect = await addWord('effect')
    const affect = await addWord('affect')
    const bob = session.addUser('Bob')
    const bobs = await addWord('bobs', bob.id)

    const response = await postAnswers([
      // A right answer: the pick is the word itself.
      { wordId: effect.id, kind: 'choose-term', correct: true, chosenWordId: affect.id },
      // The word itself.
      { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: effect.id },
      // Another user's word, or a word deleted since: the answer is still saved.
      { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: bobs.id },
      { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: randomUUID() },
    ])

    expect(response.status).toBe(201)
    expect(database.reviewLogRows).toHaveLength(4)
    expect(database.reviewLogRows.every((log) => log.chosenWordId === null)).toBe(true)
  })

  it('answers 400 when the pick is not a word id', async () => {
    const effect = await addWord('effect')

    const response = await postAnswers([
      { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: 'affect' },
    ])

    expect(response.status).toBe(400)
    expect(response.body.message).toEqual([
      expect.stringContaining(REVIEW_MESSAGES.chosenWordIdNotUuid),
    ])
  })
})
