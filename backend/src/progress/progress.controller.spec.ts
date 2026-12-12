import { randomUUID } from 'node:crypto'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { State } from 'ts-fsrs'
import { User } from '../auth/user.entity'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { ProgressController } from './progress.controller'
import { PROGRESS_MESSAGES } from './progress.rules'
import { ProgressService } from './progress.service'

const HOUR = 60 * 60_000
const DAY = 24 * HOUR

describe('progress API', () => {
  let app: INestApplication
  let database: FakeDatabase
  /** Who the requests come from: signed in by default. */
  let session: TestSession
  /** What the server thinks "now" is: Tuesday 10 March 2026, noon UTC. */
  let now: Date

  beforeEach(async () => {
    database = new FakeDatabase()
    session = createTestSession(database)
    now = new Date('2026-03-10T12:00:00Z')
    const moduleRef = await Test.createTestingModule({
      controllers: [ProgressController],
      providers: [
        ...session.providers,
        ProgressService,
        { provide: ReviewClock, useValue: { now: () => new Date(now) } },
        { provide: getRepositoryToken(User), useValue: database.users },
        { provide: getRepositoryToken(Word), useValue: database.words },
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(ReviewCard), useValue: database.reviewCards },
        { provide: getRepositoryToken(ReviewLog), useValue: database.reviewLogs },
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  /** Stores a word straight in the fake database, owned by the signed-in user unless told otherwise. */
  async function addWord(
    term: string,
    userId: string = session.user!.id,
    topicId: string | null = null,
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

  /** `count` words of the signed-in user, named `prefix-0`, `prefix-1`, … */
  async function addWords(prefix: string, count: number): Promise<Word[]> {
    const words: Word[] = []
    for (let i = 0; i < count; i++) words.push(await addWord(`${prefix}-${i}`))
    return words
  }

  /** Logs one answer about `word` at `reviewedAt`. */
  function answer(word: Word, reviewedAt: Date, correct = true): void {
    database.reviewLogRows.push(
      Object.assign(new ReviewLog(), { id: randomUUID(), wordId: word.id, reviewedAt, correct }),
    )
  }

  /** Logs one right answer about each word, `daysAgo` days before now. */
  function reviewOn(daysAgo: number, words: Word[]): void {
    for (const word of words) answer(word, new Date(now.getTime() - daysAgo * DAY))
  }

  function addCard(word: Word, state: State, lapses = 0): void {
    database.reviewCardRows.push(
      Object.assign(new ReviewCard(), {
        wordId: word.id,
        due: new Date(now.getTime() + DAY),
        stability: 5,
        difficulty: 5,
        scheduledDays: 1,
        learningStep: 0,
        reps: 3,
        lapses,
        state,
        lastReview: now,
      }),
    )
  }

  const get = (url: string) => request(app.getHttpServer()).get(url)
  const putGoal = (body: unknown, query = '?tz=UTC') =>
    request(app.getHttpServer())
      .put(`/progress/goal${query}`)
      .send(body as object)

  describe('GET /progress', () => {
    it('starts a new learner at the default goal with nothing done', async () => {
      const response = await get('/progress?tz=UTC')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        goal: 10,
        reviewedToday: 0,
        todayDone: false,
        streak: 0,
        bestStreak: 0,
        days: [
          { date: '2026-03-04', reviewed: 0 },
          { date: '2026-03-05', reviewed: 0 },
          { date: '2026-03-06', reviewed: 0 },
          { date: '2026-03-07', reviewed: 0 },
          { date: '2026-03-08', reviewed: 0 },
          { date: '2026-03-09', reviewed: 0 },
          { date: '2026-03-10', reviewed: 0 },
        ],
      })
    })

    it('counts different words reviewed today, not answers', async () => {
      const [apple, pear] = await addWords('fruit', 2)
      answer(apple, new Date(now.getTime() - HOUR))
      answer(apple, new Date(now.getTime() - HOUR), false)
      answer(pear, new Date(now.getTime() - 2 * HOUR))

      const response = await get('/progress?tz=UTC')

      expect(response.body).toMatchObject({ reviewedToday: 2, todayDone: false })
      expect(response.body.days.at(-1)).toEqual({ date: '2026-03-10', reviewed: 2 })
    })

    it('counts the days in a row that reached the goal, up to yesterday while today is not done', async () => {
      await putGoal({ goal: 3 })
      const words = await addWords('w', 3)
      reviewOn(3, words) // Saturday 7 March: done
      reviewOn(2, words) // Sunday: done
      reviewOn(1, words) // Monday: done
      reviewOn(0, words.slice(0, 2)) // today: 2 of 3, not yet
      reviewOn(5, words) // Thursday 5 March: done, but Friday was missed

      const response = await get('/progress?tz=UTC')

      expect(response.body).toMatchObject({
        goal: 3,
        reviewedToday: 2,
        todayDone: false,
        streak: 3,
        bestStreak: 3,
      })
      expect(response.body.days.map((day: { reviewed: number }) => day.reviewed)).toEqual([
        0, 3, 0, 3, 3, 3, 2,
      ])
    })

    it('adds today to the streak once the goal is reached', async () => {
      await putGoal({ goal: 2 })
      const words = await addWords('w', 2)
      reviewOn(1, words)
      reviewOn(0, words)

      const response = await get('/progress?tz=UTC')

      expect(response.body).toMatchObject({ todayDone: true, streak: 2, bestStreak: 2 })
    })

    it('keeps the longest streak after it is broken', async () => {
      await putGoal({ goal: 1 })
      const [word] = await addWords('w', 1)
      for (const daysAgo of [20, 19, 18, 17, 3]) reviewOn(daysAgo, [word])

      const response = await get('/progress?tz=UTC')

      expect(response.body).toMatchObject({ streak: 0, bestStreak: 4 })
    })

    it("counts days in the browser's time zone", async () => {
      await putGoal({ goal: 1 })
      const [word] = await addWords('w', 1)
      // 23:30 UTC on Monday is already Tuesday morning in Hanoi (UTC+7).
      answer(word, new Date('2026-03-09T23:30:00Z'))

      const utc = await get('/progress?tz=UTC')
      const hanoi = await get('/progress?tz=Asia/Ho_Chi_Minh')

      expect(utc.body).toMatchObject({ reviewedToday: 0, streak: 1 })
      expect(hanoi.body).toMatchObject({ reviewedToday: 1, todayDone: true, streak: 1 })
      expect(hanoi.body.days.at(-1)).toEqual({ date: '2026-03-10', reviewed: 1 })
    })

    it("counts days in the server's time zone when the browser sends none", async () => {
      now = new Date(2026, 2, 10, 12, 0, 0)
      const [word] = await addWords('w', 1)
      answer(word, new Date(2026, 2, 10, 0, 5))
      answer(word, new Date(2026, 2, 9, 23, 55))

      const response = await get('/progress')

      expect(response.status).toBe(200)
      expect(response.body.days.slice(-2)).toEqual([
        { date: '2026-03-09', reviewed: 1 },
        { date: '2026-03-10', reviewed: 1 },
      ])
    })

    it.each([
      ['tz is not a time zone', '?tz=Mars/Olympus', PROGRESS_MESSAGES.timeZoneUnknown],
      ['tz is empty', '?tz=', PROGRESS_MESSAGES.timeZoneUnknown],
      ['tz is far too long', `?tz=${'Europe/Paris'.repeat(10)}`, PROGRESS_MESSAGES.timeZoneUnknown],
      ['an unknown parameter is sent', '?topic=1', 'property topic should not exist'],
    ])('answers 400 when %s', async (_description, query, message) => {
      const response = await get(`/progress${query}`)
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([message])
    })
  })

  describe('PUT /progress/goal', () => {
    it('saves the goal and answers with the progress counted against it', async () => {
      const words = await addWords('w', 4)
      reviewOn(0, words)

      const response = await putGoal({ goal: 4 })

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ goal: 4, reviewedToday: 4, todayDone: true })
      expect(database.userRows.find((row) => row.id === session.user!.id)?.dailyGoal).toBe(4)
      expect((await get('/progress?tz=UTC')).body.goal).toBe(4)
    })

    it("changes only the signed-in user's goal", async () => {
      const bob = session.addUser('Bob')
      await putGoal({ goal: 25 })
      expect(database.userRows.find((row) => row.id === bob.id)?.dailyGoal).toBe(10)
    })

    it.each([
      ['goal is missing', {}],
      ['goal is 0', { goal: 0 }],
      ['goal is above 200', { goal: 201 }],
      ['goal is not whole', { goal: 2.5 }],
      ['goal is text', { goal: '12' }],
      ['goal is null', { goal: null }],
    ])('answers 400 when %s and keeps the goal', async (_description, body) => {
      const response = await putGoal(body)
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([PROGRESS_MESSAGES.goalNotWhole])
      expect(database.userRows.find((row) => row.id === session.user!.id)?.dailyGoal).toBe(10)
    })

    it('accepts the smallest and the largest goal', async () => {
      expect((await putGoal({ goal: 1 })).body.goal).toBe(1)
      expect((await putGoal({ goal: 200 })).body.goal).toBe(200)
    })

    it('answers 400 for an unknown field', async () => {
      const response = await putGoal({ goal: 5, streak: 100 })
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['property streak should not exist'])
    })
  })

  describe('GET /progress/stats', () => {
    it('is all zeros for a new learner, with 12 weeks of empty days', async () => {
      const response = await get('/progress/stats?tz=UTC')

      expect(response.status).toBe(200)
      const { days, wordsAdded, ...rest } = response.body
      expect(rest).toEqual({
        totals: { words: 0, topics: 0, answers: 0 },
        accuracy: { overall: { answers: 0, correct: 0 }, last30Days: { answers: 0, correct: 0 } },
        mastery: { new: 0, learning: 0, review: 0, relearning: 0 },
        hardest: [],
      })
      // From the Monday 11 weeks before this week's (Monday 9 March) up to today, Tuesday.
      expect(days).toHaveLength(7 * 11 + 2)
      expect(days[0]).toEqual({ date: '2025-12-22', reviewed: 0, answers: 0 })
      expect(days.at(-1)).toEqual({ date: '2026-03-10', reviewed: 0, answers: 0 })
      expect(wordsAdded).toHaveLength(12)
      expect(wordsAdded[0]).toEqual({ weekStart: '2025-12-22', added: 0 })
      expect(wordsAdded.at(-1)).toEqual({ weekStart: '2026-03-09', added: 0 })
    })

    it('counts the words, topics, answers, accuracy and states', async () => {
      await database.topics.save(
        database.topics.create({ name: 'Fruit', userId: session.user!.id }),
      )
      await database.topics.save(
        database.topics.create({ name: 'Trips', userId: session.user!.id }),
      )
      const [fresh, learning, known, forgotten] = await addWords('w', 4)
      expect(fresh).toBeDefined()
      addCard(learning, State.Learning)
      addCard(known, State.Review)
      addCard(forgotten, State.Relearning, 1)
      answer(learning, new Date(now.getTime() - HOUR))
      answer(learning, new Date(now.getTime() - HOUR), false)
      answer(known, new Date(now.getTime() - 2 * DAY))
      // Long ago: counts overall, not in the last 30 days.
      answer(forgotten, new Date(now.getTime() - 40 * DAY), false)

      const response = await get('/progress/stats?tz=UTC')

      expect(response.body.totals).toEqual({ words: 4, topics: 2, answers: 4 })
      expect(response.body.accuracy).toEqual({
        overall: { answers: 4, correct: 2 },
        last30Days: { answers: 3, correct: 2 },
      })
      expect(response.body.mastery).toEqual({ new: 1, learning: 1, review: 1, relearning: 1 })
      expect(response.body.days.at(-1)).toEqual({ date: '2026-03-10', reviewed: 1, answers: 2 })
      expect(response.body.days.at(-3)).toEqual({ date: '2026-03-08', reviewed: 1, answers: 1 })
    })

    it('counts the words added each week', async () => {
      // The fake database dates new words from 1 January 2026, a second apart.
      await addWords('w', 3)
      const response = await get('/progress/stats?tz=UTC')
      const weeks = response.body.wordsAdded as Array<{ weekStart: string; added: number }>
      expect(weeks.find((week) => week.weekStart === '2025-12-29')).toEqual({
        weekStart: '2025-12-29',
        added: 3,
      })
      expect(weeks.reduce((sum, week) => sum + week.added, 0)).toBe(3)
    })

    it('lists the hardest words first, at most five, with their ids', async () => {
      const words = await addWords('w', 7)
      // w-0: 3 lapses. w-1: 1 lapse. w-2 … w-5: wrong answers, fewer and fewer. w-6: all right.
      addCard(words[0], State.Review, 3)
      addCard(words[1], State.Review, 1)
      for (const [index, wrong] of [
        [2, 4],
        [3, 3],
        [4, 2],
        [5, 1],
      ]) {
        for (let i = 0; i < 5; i++) answer(words[index], new Date(now.getTime() - HOUR), i >= wrong)
      }
      answer(words[6], new Date(now.getTime() - HOUR))

      const response = await get('/progress/stats?tz=UTC')

      expect(response.body.hardest.map((word: { term: string }) => word.term)).toEqual([
        'w-0',
        'w-1',
        'w-2',
        'w-3',
        'w-4',
      ])
      expect(response.body.hardest[2]).toEqual({
        id: words[2].id,
        term: 'w-2',
        meaning: 'the meaning of w-2',
        lapses: 0,
        answers: 5,
        correct: 1,
      })
    })

    it('answers 400 when the time zone is unknown', async () => {
      const response = await get('/progress/stats?tz=Nowhere')
      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([PROGRESS_MESSAGES.timeZoneUnknown])
    })
  })

  describe('another user', () => {
    it("leaves another user's words, answers and topics out", async () => {
      const bob = session.addUser('Bob')
      const bobsWord = await addWord('bobs', bob.id)
      addCard(bobsWord, State.Review, 4)
      answer(bobsWord, new Date(now.getTime() - HOUR), false)
      await database.topics.save(database.topics.create({ name: 'Bobs', userId: bob.id }))
      const mine = await addWord('mine')

      const progress = await get('/progress?tz=UTC')
      const stats = await get('/progress/stats?tz=UTC')

      expect(progress.body).toMatchObject({ reviewedToday: 0, streak: 0 })
      expect(stats.body.totals).toEqual({ words: 1, topics: 0, answers: 0 })
      expect(stats.body.mastery).toEqual({ new: 1, learning: 0, review: 0, relearning: 0 })
      expect(stats.body.hardest).toEqual([])
      expect(mine).toBeDefined()
    })
  })

  describe('a signed-out visitor', () => {
    beforeEach(() => {
      session.user = null
    })

    it.each([
      ['GET /progress', () => get('/progress')],
      ['GET /progress/stats', () => get('/progress/stats')],
    ])('gets 401 from %s', async (_route, send) => {
      expect((await send()).status).toBe(401)
    })

    it('gets 401 from PUT /progress/goal and nothing changes', async () => {
      const goals = database.userRows.map((row) => row.dailyGoal)
      expect((await putGoal({ goal: 50 })).status).toBe(401)
      expect(database.userRows.map((row) => row.dailyGoal)).toEqual(goals)
    })
  })
})
