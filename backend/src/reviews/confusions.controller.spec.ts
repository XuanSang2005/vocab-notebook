import { randomUUID } from 'node:crypto'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { Rating } from 'ts-fsrs'
import { DataSource } from 'typeorm'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { ReviewCard } from './review-card.entity'
import { ReviewLog } from './review-log.entity'
import { ConfusionsController } from './confusions.controller'
import { ConfusionsService } from './confusions.service'
import { ReviewClock, ReviewScheduler } from './review-scheduler'
import { ReviewsController } from './reviews.controller'
import { ratingFor, REVIEW_MESSAGES, SLOW_RECOGNITION_MS } from './reviews.rules'
import { ReviewsService } from './reviews.service'

const MINUTE = 60_000

describe('ratingFor a pair practice answer (pick-between)', () => {
  it('rates it as recognition: Good, Hard when slow, Again when wrong', () => {
    expect(ratingFor({ kind: 'pick-between', correct: true, ms: 2000 })).toBe(Rating.Good)
    expect(ratingFor({ kind: 'pick-between', correct: true, ms: SLOW_RECOGNITION_MS + 1 })).toBe(
      Rating.Hard,
    )
    expect(ratingFor({ kind: 'pick-between', correct: false, ms: 2000 })).toBe(Rating.Again)
  })
})
const DAY = 24 * 60 * MINUTE

/**
 * Which word the learner picked when they answered wrongly (`chosenWordId`), and the pairs of
 * words they mix up that GET /reviews/confusions finds from it.
 */
describe('reviews API: words mixed up', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession
  let now: Date

  beforeEach(async () => {
    database = new FakeDatabase()
    session = createTestSession(database)
    now = new Date(2026, 2, 10, 12, 0, 0)
    const moduleRef = await Test.createTestingModule({
      controllers: [ReviewsController, ConfusionsController],
      providers: [
        ...session.providers,
        ReviewsService,
        ConfusionsService,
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

  describe('POST /reviews with chosenWordId', () => {
    it('keeps the word picked by mistake with the wrong answer', async () => {
      const effect = await addWord('effect')
      const affect = await addWord('affect')

      const response = await postAnswers([
        { wordId: effect.id, kind: 'choose-term', correct: false, chosenWordId: affect.id },
      ])

      expect(response.status).toBe(201)
      expect(database.reviewLogRows).toHaveLength(1)
      expect(database.reviewLogRows[0]).toMatchObject({
        wordId: effect.id,
        chosenWordId: affect.id,
      })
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

  describe('GET /reviews/confusions', () => {
    /** Logs a wrong answer about `asked` that picked `chosen`, `ago` milliseconds before now. */
    function logMixup(asked: Word, chosen: Word | null, ago: number, correct = false): void {
      database.reviewLogRows.push(
        Object.assign(new ReviewLog(), {
          id: randomUUID(),
          wordId: asked.id,
          chosenWordId: chosen?.id ?? null,
          correct,
          kind: 'choose-term',
          reviewedAt: new Date(now.getTime() - ago),
        }),
      )
    }

    async function confusions(query = ''): Promise<request.Response> {
      const response = await request(app.getHttpServer()).get(`/reviews/confusions${query}`)
      expect(response.status).toBe(200)
      return response
    }

    const terms = (body: Array<{ words: Array<{ term: string }> }>) =>
      body.map((pair) => pair.words.map((word) => word.term))

    it('lists the pairs mixed up at least twice in the last 30 days, the most first', async () => {
      const effect = await addWord('effect')
      const affect = await addWord('affect')
      const lend = await addWord('lend')
      const borrow = await addWord('borrow')
      const lie = await addWord('lie')
      const lay = await addWord('lay')
      logMixup(effect, affect, 3 * DAY)
      logMixup(affect, effect, 2 * DAY)
      logMixup(effect, affect, DAY)
      logMixup(borrow, lend, MINUTE)
      logMixup(borrow, lend, 2 * MINUTE)
      // Once is not a pattern.
      logMixup(lie, lay, MINUTE)

      const body = (await confusions()).body
      expect(terms(body)).toEqual([
        ['effect', 'affect'],
        ['borrow', 'lend'],
      ])
      expect(body[0]).toMatchObject({
        words: [{ id: effect.id, meaning: 'the meaning of effect' }, { id: affect.id }],
        times: 3,
        lastConfusedAt: new Date(now.getTime() - DAY).toISOString(),
      })
    })

    it('counts only wrong answers with a pick, in the period', async () => {
      const effect = await addWord('effect')
      const affect = await addWord('affect')
      logMixup(effect, affect, DAY)
      logMixup(effect, null, DAY)
      logMixup(effect, affect, DAY, true)
      logMixup(effect, affect, 31 * DAY)

      expect((await confusions()).body).toEqual([])
      expect(terms((await confusions('?days=60')).body)).toEqual([['effect', 'affect']])
    })

    it('leaves out another user’s words', async () => {
      const effect = await addWord('effect')
      const affect = await addWord('affect')
      logMixup(effect, affect, DAY)
      logMixup(effect, affect, DAY)
      const bob = session.addUser('Bob')
      const bobsA = await addWord('bobs-a', bob.id)
      const bobsB = await addWord('bobs-b', bob.id)
      logMixup(bobsA, bobsB, DAY)
      logMixup(bobsA, bobsB, DAY)

      expect(terms((await confusions()).body)).toEqual([['effect', 'affect']])

      session.user = bob
      expect(terms((await confusions()).body)).toEqual([['bobs-a', 'bobs-b']])
    })

    it('answers 400 for days out of range', async () => {
      const response = await request(app.getHttpServer()).get('/reviews/confusions?days=91')
      expect(response.status).toBe(400)
    })
  })
})
