import { randomUUID } from 'node:crypto'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { Rating, State } from 'ts-fsrs'
import { DataSource } from 'typeorm'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { ReviewCard } from './review-card.entity'
import { ReviewLog } from './review-log.entity'
import { ReviewClock, ReviewScheduler } from './review-scheduler'
import { ReviewsController } from './reviews.controller'
import { FAST_RECALL_MS, ratingFor, REVIEW_MESSAGES, SLOW_RECOGNITION_MS } from './reviews.rules'
import { ReviewsService } from './reviews.service'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** A well-formed id that no word has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'

describe('ratingFor (how a quiz answer becomes an FSRS rating)', () => {
  const cases: Array<
    [description: string, answer: Parameters<typeof ratingFor>[0], rating: number]
  > = [
    [
      'wrong recognition answer',
      { correct: false, kind: 'choose-meaning', ms: 2000 },
      Rating.Again,
    ],
    [
      'wrong typed answer, even a fast one',
      { correct: false, kind: 'type-term', ms: 1000 },
      Rating.Again,
    ],
    ['right recognition answer', { correct: true, kind: 'choose-term', ms: 4000 }, Rating.Good],
    ['right recognition answer without a time', { correct: true, kind: 'true-false' }, Rating.Good],
    [
      'right recognition answer at exactly the slow limit',
      { correct: true, kind: 'choose-meaning', ms: SLOW_RECOGNITION_MS },
      Rating.Good,
    ],
    [
      'right but slow recognition answer',
      { correct: true, kind: 'true-false', ms: SLOW_RECOGNITION_MS + 1 },
      Rating.Hard,
    ],
    ['right typed answer', { correct: true, kind: 'type-term', ms: 8000 }, Rating.Good],
    ['right typed answer without a time', { correct: true, kind: 'fill-blank' }, Rating.Good],
    [
      'right typed answer at exactly the fast limit',
      { correct: true, kind: 'unscramble', ms: FAST_RECALL_MS },
      Rating.Good,
    ],
    [
      'right and fast typed answer',
      { correct: true, kind: 'fill-blank', ms: FAST_RECALL_MS - 1 },
      Rating.Easy,
    ],
    [
      'right and fast listen-and-type answer',
      { correct: true, kind: 'listen-type', ms: 3000 },
      Rating.Easy,
    ],
    [
      'right and slow typed answer is not Hard',
      { correct: true, kind: 'type-term', ms: 60_000 },
      Rating.Good,
    ],
    [
      'right and fast typed answer with a spelling slip is Hard, not Easy',
      { correct: true, kind: 'type-term', ms: 2000, typo: true },
      Rating.Hard,
    ],
    [
      'right and slow typed answer with a spelling slip is Hard, not Good',
      { correct: true, kind: 'listen-type', ms: 30_000, typo: true },
      Rating.Hard,
    ],
    [
      'wrong answer marked as a slip is still Again',
      { correct: false, kind: 'fill-blank', ms: 2000, typo: true },
      Rating.Again,
    ],
    [
      'typo null changes nothing',
      { correct: true, kind: 'unscramble', ms: 2000, typo: null },
      Rating.Easy,
    ],
    [
      'typo false changes nothing',
      { correct: true, kind: 'unscramble', ms: 2000, typo: false },
      Rating.Easy,
    ],
    [
      'right pick-usage answer after 30 s is still Good (it has three sentences to read)',
      { correct: true, kind: 'pick-usage', ms: 30_000 },
      Rating.Good,
    ],
    [
      'right pick-usage answer after more than 40 s is Hard',
      { correct: true, kind: 'pick-usage', ms: 40_001 },
      Rating.Hard,
    ],
    [
      'right context-blank answer in 8 s is Easy (a new sentence to read first)',
      { correct: true, kind: 'context-blank', ms: 8000 },
      Rating.Easy,
    ],
    [
      'right context-blank answer in 10 s is Good',
      { correct: true, kind: 'context-blank', ms: 10_000 },
      Rating.Good,
    ],
    [
      'right story gap typed in 3 s is Easy (the time spent in that gap only)',
      { correct: true, kind: 'story-blank', ms: 3000 },
      Rating.Easy,
    ],
    [
      'right story gap with a spelling slip is Hard',
      { correct: true, kind: 'story-blank', ms: 3000, typo: true },
      Rating.Hard,
    ],
    [
      'right written sentence is Good, even a fast one',
      { correct: true, kind: 'write-sentence', ms: 2000 },
      Rating.Good,
    ],
    [
      'right translation with a small mistake is Hard',
      { correct: true, kind: 'translate', ms: 20_000, typo: true },
      Rating.Hard,
    ],
    ['wrong translation is Again', { correct: false, kind: 'translate', ms: 20_000 }, Rating.Again],
    [
      'right answer to Penny’s question is Good, even a slow one (writing takes time)',
      { correct: true, kind: 'answer-question', ms: 60_000 },
      Rating.Good,
    ],
    [
      'a word used with a small slip in a Talk with Penny answer is Hard',
      { correct: true, kind: 'talk-answer', ms: 3000, typo: true },
      Rating.Hard,
    ],
    [
      'a word used right in a Talk with Penny answer is Good, even a slow one',
      { correct: true, kind: 'talk-answer', ms: 60_000 },
      Rating.Good,
    ],
    [
      'a word missing from a Talk with Penny answer is Again',
      { correct: false, kind: 'talk-answer', ms: 30_000 },
      Rating.Again,
    ],
    [
      'a kind named like a built-in property counts as recognition',
      { correct: true, kind: 'constructor', ms: 4000 },
      Rating.Good,
    ],
    [
      'unknown kind counts as recognition (fast: Good, not Easy)',
      { correct: true, kind: 'match-pairs', ms: 1000 },
      Rating.Good,
    ],
    [
      'unknown kind counts as recognition (slow: Hard)',
      { correct: true, kind: 'match-pairs', ms: 20_000 },
      Rating.Hard,
    ],
  ]

  it.each(cases)('%s', (_description, answer, rating) => {
    expect(ratingFor(answer)).toBe(rating)
  })
})

describe('reviews API', () => {
  let app: INestApplication
  let database: FakeDatabase
  /** Who the requests come from: signed in by default. */
  let session: TestSession
  /** What the server thinks "now" is. Noon local time, so "later today" is unambiguous. */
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
        // The fake database stands in for the DataSource: it runs transactions.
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

  /**
   * Stores a word straight in the fake database, owned by the signed-in user unless `userId`
   * says otherwise. Each one is a second newer than the one before.
   */
  async function addWord(
    term: string,
    topicId: string | null = null,
    userId: string = session.user!.id,
  ): Promise<Word> {
    return database.words.save(
      database.words.create({
        userId,
        term,
        meaning: `the meaning of ${term}`,
        example: null,
        tags: [],
        topicId,
      }),
    )
  }

  /** Gives a word a card that is in the review state and due at `due`. */
  function addCard(word: Word, due: Date, fields: Partial<ReviewCard> = {}): void {
    database.reviewCardRows.push(
      Object.assign(new ReviewCard(), {
        wordId: word.id,
        due,
        stability: 5,
        difficulty: 5,
        scheduledDays: 5,
        learningStep: 0,
        reps: 3,
        lapses: 1,
        state: State.Review,
        lastReview: new Date(due.getTime() - 5 * DAY),
        ...fields,
      }),
    )
  }

  async function dueTerms(query = ''): Promise<string[]> {
    const response = await request(app.getHttpServer()).get(`/reviews/due${query}`)
    expect(response.status).toBe(200)
    return response.body.map((item: { word: { term: string } }) => item.word.term)
  }

  function postAnswers(answers: unknown): request.Test {
    return request(app.getHttpServer()).post('/reviews').send({ answers })
  }

  describe('GET /reviews/due', () => {
    it('is empty when there are no words', async () => {
      expect(await dueTerms()).toEqual([])
    })

    it('lists due words most overdue first, then new words oldest first, and leaves out words not yet due', async () => {
      const newOlder = await addWord('new-older')
      const dueYesterday = await addWord('due-yesterday')
      const dueTomorrow = await addWord('due-tomorrow')
      const dueLastWeek = await addWord('due-last-week')
      await addWord('new-newer')
      const dueRightNow = await addWord('due-right-now')
      addCard(dueYesterday, new Date(now.getTime() - DAY))
      addCard(dueTomorrow, new Date(now.getTime() + DAY))
      addCard(dueLastWeek, new Date(now.getTime() - 7 * DAY))
      addCard(dueRightNow, new Date(now))
      expect(newOlder).toBeDefined()

      expect(await dueTerms()).toEqual([
        'due-last-week',
        'due-yesterday',
        'due-right-now',
        'new-older',
        'new-newer',
      ])
    })

    it('sends each word as GET /api/words does, with its review status', async () => {
      const fresh = await addWord('fresh')
      const known = await addWord('known')
      const due = new Date(now.getTime() - HOUR)
      addCard(known, due, { state: State.Relearning, reps: 7, lapses: 2 })

      const response = await request(app.getHttpServer()).get('/reviews/due')

      expect(response.body).toEqual([
        {
          word: JSON.parse(JSON.stringify(known)),
          review: { due: due.toISOString(), state: 'relearning', reps: 7, lapses: 2 },
        },
        {
          word: JSON.parse(JSON.stringify(fresh)),
          review: { due: null, state: 'new', reps: 0, lapses: 0 },
        },
      ])
    })

    it('gives at most `limit` words, due ones first', async () => {
      const overdue = await addWord('overdue')
      await addWord('new-1')
      await addWord('new-2')
      addCard(overdue, new Date(now.getTime() - HOUR))

      expect(await dueTerms('?limit=1')).toEqual(['overdue'])
      expect(await dueTerms('?limit=2')).toEqual(['overdue', 'new-1'])
      expect(await dueTerms('?limit=100')).toEqual(['overdue', 'new-1', 'new-2'])
    })

    it('gives 20 words when no limit is asked for', async () => {
      for (let i = 0; i < 25; i++) await addWord(`word-${i}`)
      expect(await dueTerms()).toHaveLength(20)
    })

    it("lists only the topic's words when a topic is asked for", async () => {
      const travel = randomUUID()
      const food = randomUUID()
      const tram = await addWord('tram', travel)
      const bread = await addWord('bread', food)
      await addWord('visa', travel)
      await addWord('no-topic')
      addCard(tram, new Date(now.getTime() - HOUR))
      addCard(bread, new Date(now.getTime() - DAY))

      expect(await dueTerms(`?topic=${travel}`)).toEqual(['tram', 'visa'])
      expect(await dueTerms(`?topic=${food}`)).toEqual(['bread'])
      expect(await dueTerms(`?topic=${MISSING_ID}`)).toEqual([])
    })

    it.each([
      ['limit is 0', '?limit=0', REVIEW_MESSAGES.limitNotWhole],
      ['limit is above 100', '?limit=101', REVIEW_MESSAGES.limitNotWhole],
      ['limit is not a number', '?limit=many', REVIEW_MESSAGES.limitNotWhole],
      ['limit is not whole', '?limit=2.5', REVIEW_MESSAGES.limitNotWhole],
      ['limit is empty', '?limit=', REVIEW_MESSAGES.limitNotWhole],
      ['topic is not an id', '?topic=travel', REVIEW_MESSAGES.topicNotUuid],
      ['an unknown parameter is sent', '?sort=new', 'property sort should not exist'],
    ])('answers 400 when %s', async (_description, query, message) => {
      const response = await request(app.getHttpServer()).get(`/reviews/due${query}`)
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([message])
    })
  })

  describe('GET /reviews/summary', () => {
    it('counts zero with no words', async () => {
      const response = await request(app.getHttpServer()).get('/reviews/summary')
      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        dueNow: 0,
        dueToday: 0,
        newCount: 0,
        reviewedToday: 0,
        nextDueAt: null,
      })
    })

    it('counts due now, due today, new, reviewed today and the next due time', async () => {
      const overdue = await addWord('overdue')
      const dueNow = await addWord('due-now')
      const laterToday = await addWord('later-today')
      const tomorrow = await addWord('tomorrow')
      const answered = await addWord('answered')
      await addWord('new-1')
      await addWord('new-2')
      addCard(overdue, new Date(now.getTime() - 2 * DAY))
      addCard(dueNow, new Date(now))
      addCard(laterToday, new Date(now.getTime() + 2 * HOUR))
      addCard(tomorrow, new Date(now.getTime() + DAY))
      // An answer yesterday does not count as reviewed today.
      database.reviewLogRows.push(
        Object.assign(new ReviewLog(), {
          id: randomUUID(),
          wordId: tomorrow.id,
          reviewedAt: new Date(now.getTime() - DAY),
        }),
      )
      // Two answers today about the same word count as one word reviewed.
      const posted = await postAnswers([
        { wordId: answered.id, kind: 'choose-meaning', correct: true },
        { wordId: answered.id, kind: 'type-term', correct: true },
      ])
      expect(posted.status).toBe(201)
      const answeredDue = new Date(posted.body[0].due)

      const response = await request(app.getHttpServer()).get('/reviews/summary')

      const nextDue = Math.min(answeredDue.getTime(), now.getTime() + 2 * HOUR)
      expect(response.body).toEqual({
        dueNow: 2,
        // overdue, due-now, later-today, and "answered" when its next step is still today.
        dueToday: answeredDue.getDate() === now.getDate() ? 4 : 3,
        newCount: 2,
        reviewedToday: 1,
        nextDueAt: new Date(nextDue).toISOString(),
      })
    })

    it("counts only the topic's words when a topic is asked for", async () => {
      const travel = randomUUID()
      const tram = await addWord('tram', travel)
      await addWord('visa', travel)
      const bread = await addWord('bread', randomUUID())
      await addWord('no-topic')
      addCard(tram, new Date(now.getTime() - HOUR))
      addCard(bread, new Date(now.getTime() - HOUR))
      await postAnswers([{ wordId: bread.id, kind: 'true-false', correct: true }])

      const response = await request(app.getHttpServer()).get(`/reviews/summary?topic=${travel}`)

      expect(response.body).toEqual({
        dueNow: 1,
        dueToday: 1,
        newCount: 1,
        reviewedToday: 0,
        nextDueAt: null,
      })
    })

    it('answers 400 when the topic is not an id', async () => {
      const response = await request(app.getHttpServer()).get('/reviews/summary?topic=1')
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([REVIEW_MESSAGES.topicNotUuid])
    })
  })

  describe('GET /reviews/mastery', () => {
    async function mastery(query = ''): Promise<request.Response> {
      const response = await request(app.getHttpServer()).get(`/reviews/mastery${query}`)
      expect(response.status).toBe(200)
      return response
    }

    it('is empty when there are no words', async () => {
      expect((await mastery()).body).toEqual({})
    })

    it("gives every word's level, due time and lapses, keyed by the word's id", async () => {
      const fresh = await addWord('fresh')
      const learning = await addWord('learning')
      const familiar = await addWord('familiar')
      const mastered = await addWord('mastered')
      const inLearning = new Date(now.getTime() + 10 * MINUTE)
      const inFourDays = new Date(now.getTime() + 4 * DAY)
      const inMonth = new Date(now.getTime() + 30 * DAY)
      addCard(learning, inLearning, { state: State.Relearning, stability: 3, lapses: 2 })
      addCard(familiar, inFourDays, { state: State.Review, stability: 4, lapses: 0 })
      addCard(mastered, inMonth, { state: State.Review, stability: 30, lapses: 1 })

      expect((await mastery()).body).toEqual({
        [fresh.id]: { level: 'new', due: null, lapses: 0 },
        [learning.id]: { level: 'learning', due: inLearning.toISOString(), lapses: 2 },
        [familiar.id]: { level: 'familiar', due: inFourDays.toISOString(), lapses: 0 },
        [mastered.id]: { level: 'mastered', due: inMonth.toISOString(), lapses: 1 },
      })
    })

    it("gives only the topic's words when a topic is asked for", async () => {
      const travel = randomUUID()
      const tram = await addWord('tram', travel)
      const visa = await addWord('visa', travel)
      await addWord('bread', randomUUID())
      await addWord('no-topic')
      addCard(tram, new Date(now.getTime() + DAY), { stability: 40 })

      const body = (await mastery(`?topic=${travel}`)).body
      expect(Object.keys(body).toSorted()).toEqual([tram.id, visa.id].toSorted())
      expect(body[tram.id].level).toBe('mastered')
      expect((await mastery(`?topic=${MISSING_ID}`)).body).toEqual({})
    })

    it('gives the words without a topic for ?topic=unsorted', async () => {
      await addWord('tram', randomUUID())
      const loose = await addWord('loose')

      expect((await mastery('?topic=unsorted')).body).toEqual({
        [loose.id]: { level: 'new', due: null, lapses: 0 },
      })
    })

    it('follows the answers: a new word answered right is no longer new', async () => {
      const word = await addWord('apple')
      await postAnswers([{ wordId: word.id, kind: 'choose-term', correct: true }])

      expect((await mastery()).body[word.id].level).toBe('learning')
    })

    it('answers 400 when the topic is neither an id nor "unsorted"', async () => {
      const response = await request(app.getHttpServer()).get('/reviews/mastery?topic=travel')
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([REVIEW_MESSAGES.topicNotUuidOrUnsorted])
    })
  })

  describe('GET /reviews/missed', () => {
    async function missed(query = ''): Promise<request.Response> {
      const response = await request(app.getHttpServer()).get(`/reviews/missed${query}`)
      expect(response.status).toBe(200)
      return response
    }

    /** Logs an answer about `word`, `ago` milliseconds before now. */
    function logAnswer(word: Word, correct: boolean, ago: number): void {
      database.reviewLogRows.push(
        Object.assign(new ReviewLog(), {
          id: randomUUID(),
          wordId: word.id,
          correct,
          kind: 'type-term',
          reviewedAt: new Date(now.getTime() - ago),
        }),
      )
    }

    it('is empty when nothing was missed', async () => {
      const word = await addWord('apple')
      logAnswer(word, true, HOUR)

      expect((await missed()).body).toEqual([])
    })

    it('lists the words missed in the last 7 days, the most missed first, then the latest', async () => {
      const often = await addWord('often')
      const lately = await addWord('lately')
      const earlier = await addWord('earlier')
      const right = await addWord('right')
      const old = await addWord('old')
      addCard(often, new Date(now.getTime() + 10 * MINUTE), { state: State.Relearning, lapses: 2 })
      logAnswer(often, false, 2 * DAY)
      logAnswer(often, false, 2 * DAY - MINUTE)
      logAnswer(often, true, 2 * DAY - 2 * MINUTE)
      logAnswer(lately, false, HOUR)
      logAnswer(earlier, false, 3 * DAY)
      logAnswer(right, true, HOUR)
      logAnswer(old, false, 8 * DAY)

      const body = (await missed()).body
      expect(body.map((entry: { word: { term: string } }) => entry.word.term)).toEqual([
        'often',
        'lately',
        'earlier',
      ])
      expect(body[0]).toMatchObject({
        word: { id: often.id, term: 'often' },
        review: { state: 'relearning', lapses: 2 },
        misses: 2,
        lastMissedAt: new Date(now.getTime() - 2 * DAY + MINUTE).toISOString(),
      })
      expect(body[1]).toMatchObject({ misses: 1, review: { state: 'new', due: null } })
    })

    it('looks further back with ?days', async () => {
      const old = await addWord('old')
      logAnswer(old, false, 20 * DAY)

      expect((await missed()).body).toEqual([])
      expect((await missed('?days=30')).body).toHaveLength(1)
    })

    it('gives only one topic’s words, or those without a topic', async () => {
      const travel = randomUUID()
      const tram = await addWord('tram', travel)
      const loose = await addWord('loose')
      logAnswer(tram, false, HOUR)
      logAnswer(loose, false, HOUR)

      const terms = async (query: string) =>
        (await missed(query)).body.map((entry: { word: { term: string } }) => entry.word.term)
      expect(await terms(`?topic=${travel}`)).toEqual(['tram'])
      expect(await terms('?topic=unsorted')).toEqual(['loose'])
    })

    it('leaves out another user’s words', async () => {
      const bob = session.addUser('Bob')
      const theirs = await addWord('theirs', null, bob.id)
      logAnswer(theirs, false, HOUR)

      expect((await missed()).body).toEqual([])
    })

    it.each(['0', '91', '2.5', 'week'])('answers 400 for ?days=%s', async (days) => {
      const response = await request(app.getHttpServer()).get(`/reviews/missed?days=${days}`)
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([REVIEW_MESSAGES.daysNotWhole])
    })
  })

  describe('POST /reviews', () => {
    it("creates a new word's card and writes a log", async () => {
      const word = await addWord('apple')

      const response = await postAnswers([
        { wordId: word.id, kind: 'choose-meaning', correct: true, ms: 3200 },
      ])

      expect(response.status).toBe(201)
      // Good on a new word: the second learning step, 10 minutes.
      const due = new Date(now.getTime() + 10 * MINUTE).toISOString()
      expect(response.body).toEqual([{ wordId: word.id, due, state: 'learning' }])

      expect(database.reviewCardRows).toHaveLength(1)
      expect(database.reviewCardRows[0]).toMatchObject({
        wordId: word.id,
        due: new Date(due),
        state: State.Learning,
        reps: 1,
        lapses: 0,
        lastReview: now,
      })
      expect(database.reviewCardRows[0].stability).toBeGreaterThan(0)

      expect(database.reviewLogRows).toHaveLength(1)
      expect(database.reviewLogRows[0]).toMatchObject({
        wordId: word.id,
        rating: Rating.Good,
        kind: 'choose-meaning',
        correct: true,
        ms: 3200,
        stateBefore: State.New,
        dueBefore: null,
        stabilityAfter: database.reviewCardRows[0].stability,
        difficultyAfter: database.reviewCardRows[0].difficulty,
        reviewedAt: now,
      })
    })

    it('takes the word out of the due list until it is due again', async () => {
      const word = await addWord('apple')
      await postAnswers([{ wordId: word.id, kind: 'choose-term', correct: true }])

      expect(await dueTerms()).toEqual([])
      now = new Date(now.getTime() + 11 * MINUTE)
      expect(await dueTerms()).toEqual(['apple'])
    })

    it('updates an existing card: a wrong answer on a learned word is a lapse', async () => {
      const word = await addWord('apple')
      const dueBefore = new Date(now.getTime() - DAY)
      addCard(word, dueBefore, { reps: 4, lapses: 0 })

      const response = await postAnswers([
        { wordId: word.id, kind: 'type-term', correct: false, ms: 9000 },
      ])

      expect(response.body).toEqual([
        {
          wordId: word.id,
          due: new Date(now.getTime() + 10 * MINUTE).toISOString(),
          state: 'relearning',
        },
      ])
      expect(database.reviewCardRows).toHaveLength(1)
      expect(database.reviewCardRows[0]).toMatchObject({
        reps: 5,
        lapses: 1,
        state: State.Relearning,
      })
      expect(database.reviewLogRows[0]).toMatchObject({
        rating: Rating.Again,
        correct: false,
        stateBefore: State.Review,
        dueBefore,
      })
    })

    it('a fast right typed answer on a new word is Easy: it skips learning', async () => {
      const word = await addWord('apple')

      const response = await postAnswers([
        { wordId: word.id, kind: 'type-term', correct: true, ms: 2000 },
      ])

      expect(response.body[0].state).toBe('review')
      expect(new Date(response.body[0].due).getTime()).toBeGreaterThan(now.getTime() + 2 * DAY)
      expect(database.reviewLogRows[0].rating).toBe(Rating.Easy)
    })

    it('a fast right typed answer with a spelling slip is Hard, not Easy', async () => {
      const word = await addWord('apple')

      const response = await postAnswers([
        { wordId: word.id, kind: 'type-term', correct: true, typo: true, ms: 2000 },
      ])

      expect(response.status).toBe(201)
      expect(database.reviewLogRows[0].rating).toBe(Rating.Hard)
    })

    it('applies several answers about one word in the order they were given', async () => {
      const word = await addWord('apple')
      const other = await addWord('pear')

      // Sent out of order: answeredAt decides.
      const response = await postAnswers([
        {
          wordId: word.id,
          kind: 'choose-meaning',
          correct: true,
          answeredAt: new Date(now.getTime() - 1 * MINUTE).toISOString(),
        },
        { wordId: other.id, kind: 'true-false', correct: true },
        {
          wordId: word.id,
          kind: 'type-term',
          correct: false,
          answeredAt: new Date(now.getTime() - 3 * MINUTE).toISOString(),
        },
      ])

      expect(response.status).toBe(201)
      // One entry per word, in the order of each word's first answer.
      expect(response.body.map((result: { wordId: string }) => result.wordId)).toEqual([
        word.id,
        other.id,
      ])
      const appleLogs = database.reviewLogRows.filter((log) => log.wordId === word.id)
      expect(appleLogs.map((log) => [log.rating, log.reviewedAt])).toEqual([
        [Rating.Again, new Date(now.getTime() - 3 * MINUTE)],
        [Rating.Good, new Date(now.getTime() - 1 * MINUTE)],
      ])
      // The second answer started from the card the first one left.
      expect(appleLogs[1].stateBefore).toBe(State.Learning)
      const card = database.reviewCardRows.find((row) => row.wordId === word.id)!
      expect(card.reps).toBe(2)
      expect(card.lastReview).toEqual(new Date(now.getTime() - 1 * MINUTE))
      expect(database.reviewCardRows).toHaveLength(2)
    })

    it('counts an answer time in the future as now', async () => {
      const word = await addWord('apple')
      await postAnswers([
        {
          wordId: word.id,
          kind: 'choose-term',
          correct: true,
          answeredAt: new Date(now.getTime() + DAY).toISOString(),
        },
      ])
      expect(database.reviewLogRows[0].reviewedAt).toEqual(now)
    })

    it('answers 404 for an unknown word and saves nothing, not even the other answers', async () => {
      const word = await addWord('apple')

      const response = await postAnswers([
        { wordId: word.id, kind: 'choose-term', correct: true },
        { wordId: MISSING_ID, kind: 'choose-term', correct: true },
      ])

      expect(response.status).toBe(404)
      expect(response.body).toEqual({
        statusCode: 404,
        message: REVIEW_MESSAGES.wordNotFound,
        error: 'Not Found',
      })
      expect(database.reviewCardRows).toEqual([])
      expect(database.reviewLogRows).toEqual([])
    })

    const valid = { wordId: MISSING_ID, kind: 'choose-term', correct: true }

    it.each([
      ['answers is missing', undefined, REVIEW_MESSAGES.answersNotList],
      ['answers is not a list', 'all of them', REVIEW_MESSAGES.answersNotList],
      ['answers is empty', [], REVIEW_MESSAGES.answersEmpty],
      ['there are more than 200 answers', Array(201).fill(valid), REVIEW_MESSAGES.answersTooMany],
      ['an answer is not an object', [7], REVIEW_MESSAGES.answerNotObject],
      ['wordId is missing', [{ ...valid, wordId: undefined }], REVIEW_MESSAGES.wordIdNotUuid],
      ['wordId is not an id', [{ ...valid, wordId: 'apple' }], REVIEW_MESSAGES.wordIdNotUuid],
      ['kind is missing', [{ ...valid, kind: undefined }], REVIEW_MESSAGES.kindRequired],
      ['kind is empty', [{ ...valid, kind: '  ' }], REVIEW_MESSAGES.kindRequired],
      ['kind is too long', [{ ...valid, kind: 'k'.repeat(31) }], REVIEW_MESSAGES.kindTooLong],
      ['correct is missing', [{ ...valid, correct: undefined }], REVIEW_MESSAGES.correctNotBoolean],
      [
        'correct is not a boolean',
        [{ ...valid, correct: 'yes' }],
        REVIEW_MESSAGES.correctNotBoolean,
      ],
      ['typo is not a boolean', [{ ...valid, typo: 'yes' }], REVIEW_MESSAGES.typoNotBoolean],
      ['ms is negative', [{ ...valid, ms: -1 }], REVIEW_MESSAGES.msNotWhole],
      ['ms is not whole', [{ ...valid, ms: 1.5 }], REVIEW_MESSAGES.msNotWhole],
      ['ms is over an hour', [{ ...valid, ms: 3_600_001 }], REVIEW_MESSAGES.msNotWhole],
      [
        'answeredAt is not a date',
        [{ ...valid, answeredAt: 'yesterday' }],
        REVIEW_MESSAGES.answeredAtNotDate,
      ],
      [
        'an answer has an unknown field',
        [{ ...valid, rating: 4 }],
        'property rating should not exist',
      ],
    ])('answers 400 when %s', async (_description, answers, message) => {
      const response = await postAnswers(answers)
      expect(response.status).toBe(400)
      expect(response.body.message).toHaveLength(1)
      expect(response.body.message[0]).toContain(message)
      expect(database.reviewLogRows).toEqual([])
    })

    it('accepts ms, answeredAt and typo as null', async () => {
      const word = await addWord('apple')
      const response = await postAnswers([
        {
          wordId: word.id,
          kind: 'choose-term',
          correct: true,
          typo: null,
          ms: null,
          answeredAt: null,
        },
      ])
      expect(response.status).toBe(201)
      expect(database.reviewLogRows[0]).toMatchObject({ ms: null, reviewedAt: now })
    })
  })

  describe('another user', () => {
    /** Bob's words, each with a card due an hour ago and an answer logged today. */
    async function addBobsWords(topicId: string | null = null): Promise<Word[]> {
      const bob = session.addUser('Bob')
      const words = [
        await addWord('bobs-due', topicId, bob.id),
        await addWord('bobs-new', topicId, bob.id),
      ]
      addCard(words[0], new Date(now.getTime() - HOUR))
      database.reviewLogRows.push(
        Object.assign(new ReviewLog(), {
          id: randomUUID(),
          wordId: words[0].id,
          reviewedAt: new Date(now.getTime() - MINUTE),
        }),
      )
      return words
    }

    it("leaves another user's words out of the due list", async () => {
      const travel = randomUUID()
      await addBobsWords(travel)
      const mine = await addWord('mine', travel)
      addCard(mine, new Date(now.getTime() - DAY))

      expect(await dueTerms()).toEqual(['mine'])
      expect(await dueTerms(`?topic=${travel}`)).toEqual(['mine'])
    })

    it("leaves another user's words out of the summary", async () => {
      await addBobsWords()
      await addWord('mine')

      const response = await request(app.getHttpServer()).get('/reviews/summary')

      expect(response.body).toEqual({
        dueNow: 0,
        dueToday: 0,
        newCount: 1,
        reviewedToday: 0,
        nextDueAt: null,
      })
    })

    it("leaves another user's words out of the mastery map", async () => {
      const travel = randomUUID()
      await addBobsWords(travel)
      await addBobsWords()
      const mine = await addWord('mine', travel)

      for (const query of ['', `?topic=${travel}`, '?topic=unsorted']) {
        const response = await request(app.getHttpServer()).get(`/reviews/mastery${query}`)
        expect(Object.keys(response.body)).toEqual(query === '?topic=unsorted' ? [] : [mine.id])
      }
    })

    it("answers 404 for another user's word and saves nothing", async () => {
      const [bobsWord] = await addBobsWords()
      const mine = await addWord('mine')
      const cardsBefore = [...database.reviewCardRows]
      const logsBefore = [...database.reviewLogRows]

      const response = await postAnswers([
        { wordId: mine.id, kind: 'choose-term', correct: true },
        { wordId: bobsWord.id, kind: 'choose-term', correct: false },
      ])

      expect(response.status).toBe(404)
      expect(response.body.message).toBe(REVIEW_MESSAGES.wordNotFound)
      expect(database.reviewCardRows).toEqual(cardsBefore)
      expect(database.reviewLogRows).toEqual(logsBefore)
    })
  })

  describe('a signed-out visitor', () => {
    beforeEach(async () => {
      await addWord('apple')
      session.user = null
    })

    it.each([
      ['GET /reviews/due', () => request(app.getHttpServer()).get('/reviews/due')],
      ['GET /reviews/summary', () => request(app.getHttpServer()).get('/reviews/summary')],
      ['GET /reviews/mastery', () => request(app.getHttpServer()).get('/reviews/mastery')],
    ])('gets 401 from %s', async (_route, send) => {
      const response = await send()
      expect(response.status).toBe(401)
    })

    it('gets 401 from POST /reviews and nothing is saved', async () => {
      const [word] = database.wordRows

      const response = await postAnswers([{ wordId: word.id, kind: 'choose-term', correct: true }])

      expect(response.status).toBe(401)
      expect(database.reviewCardRows).toEqual([])
      expect(database.reviewLogRows).toEqual([])
    })
  })
})
