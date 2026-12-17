import { type INestApplication, Logger, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { State } from 'ts-fsrs'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { FakeDatabase } from '../testing/fake-database'
import { FakePushSubscriptionsRepository } from '../testing/fake-push-subscriptions'
import { createTestSession, type TestSession } from '../testing/test-app'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { PushSender, type PushTarget, type SendOutcome } from './push-sender'
import { PushSubscription } from './push-subscription.entity'
import { RemindersController } from './reminders.controller'
import { REMINDER_MESSAGES, type ReminderMessage } from './reminders.rules'
import { RemindersService } from './reminders.service'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** A subscription as the browser sends it. */
function subscription(name = 'phone') {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    keys: { p256dh: `p256dh-of-${name}`, auth: `auth-of-${name}` },
  }
}

describe('reminders', () => {
  let app: INestApplication
  let database: FakeDatabase
  let subscriptions: FakePushSubscriptionsRepository
  let session: TestSession
  let service: RemindersService
  /** What the server thinks "now" is: 2 p.m. on a Tuesday, in the server's local time. */
  let now: Date
  /** The fake push sender: what it was asked to send, and what it answers per endpoint. */
  let publicKey: string | null
  let sent: Array<{ target: PushTarget; message: ReminderMessage }>
  let outcomes: Map<string, SendOutcome>
  /** Called with each message the fake push sender is asked to send. */
  let onSend: (target: PushTarget) => void

  beforeEach(async () => {
    database = new FakeDatabase()
    subscriptions = new FakePushSubscriptionsRepository(database)
    session = createTestSession(database)
    now = new Date(2026, 2, 10, 14, 0)
    publicKey = 'BServerPublicKey'
    sent = []
    outcomes = new Map()
    onSend = () => {}
    const sender = {
      get publicKey() {
        return publicKey
      },
      send: async (target: PushTarget, message: ReminderMessage) => {
        sent.push({ target, message })
        onSend(target)
        // Something unexpected, such as the database going away halfway.
        if (target.endpoint.endsWith('/broken')) throw new Error('boom')
        return outcomes.get(target.endpoint) ?? 'sent'
      },
    }

    const moduleRef = await Test.createTestingModule({
      controllers: [RemindersController],
      providers: [
        ...session.providers,
        RemindersService,
        { provide: PushSender, useValue: sender },
        { provide: ReviewClock, useValue: { now: () => new Date(now) } },
        { provide: getRepositoryToken(PushSubscription), useValue: subscriptions },
        { provide: getRepositoryToken(Word), useValue: database.words },
        { provide: getRepositoryToken(ReviewCard), useValue: database.reviewCards },
        { provide: getRepositoryToken(ReviewLog), useValue: database.reviewLogs },
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
    service = moduleRef.get(RemindersService)
  })

  afterEach(async () => {
    await app.close()
  })

  /** Subscribes the signed-in user's browser `name` through the API. */
  async function subscribe(name = 'phone') {
    await request(app.getHttpServer())
      .put('/reminders/subscription')
      .send(subscription(name))
      .expect(204)
  }

  /** `count` words of `userId`, each reviewed once and due `dueIn` from now (negative: overdue). */
  async function addDueWords(count: number, dueIn = -HOUR, userId = session.user!.id) {
    for (let i = 0; i < count; i++) {
      const word = await database.words.save(
        database.words.create({ userId, term: `word-${i}`, meaning: 'm', tags: [], topicId: null }),
      )
      await database.reviewCards.save([
        database.reviewCards.create({
          wordId: word.id,
          due: new Date(now.getTime() + dueIn),
          stability: 1,
          difficulty: 5,
          scheduledDays: 1,
          learningStep: 0,
          reps: 1,
          lapses: 0,
          state: State.Review,
          lastReview: new Date(now.getTime() - 2 * 24 * HOUR),
        }),
      ])
    }
  }

  /** An answer about one of `userId`'s words at `at`. */
  async function reviewAt(at: Date, userId = session.user!.id) {
    const word = database.wordRows.find((row) => row.userId === userId)!
    await database.reviewLogs.save([
      database.reviewLogs.create({ wordId: word.id, correct: true, reviewedAt: at }),
    ])
  }

  describe('GET /reminders/key', () => {
    it("gives the server's VAPID public key", async () => {
      const response = await request(app.getHttpServer()).get('/reminders/key').expect(200)
      expect(response.body).toEqual({ publicKey: 'BServerPublicKey' })
    })

    it('says null when reminders are not set up on the server', async () => {
      publicKey = null
      const response = await request(app.getHttpServer()).get('/reminders/key').expect(200)
      expect(response.body).toEqual({ publicKey: null })
    })

    it('needs a signed-in person', async () => {
      session.user = null
      await request(app.getHttpServer()).get('/reminders/key').expect(401)
    })
  })

  describe('PUT /reminders/subscription', () => {
    it("keeps the browser's subscription for the signed-in person", async () => {
      await subscribe('phone')
      expect(subscriptions.rows).toHaveLength(1)
      expect(subscriptions.rows[0]).toMatchObject({
        userId: session.user!.id,
        endpoint: 'https://fcm.googleapis.com/fcm/send/phone',
        p256dh: 'p256dh-of-phone',
        auth: 'auth-of-phone',
      })
    })

    it('updates the row when the same browser subscribes again, even for someone else', async () => {
      await subscribe('laptop')
      await subscribe('laptop')
      expect(subscriptions.rows).toHaveLength(1)

      // Someone else signs in on the same laptop and turns reminders on: they are theirs now.
      const bob = session.signInAsNewUser('Bob')
      await subscribe('laptop')
      expect(subscriptions.rows).toHaveLength(1)
      expect(subscriptions.rows[0].userId).toBe(bob.id)
    })

    it('refuses a subscription that is not an https push address with its keys', async () => {
      const server = app.getHttpServer()
      const cases = [
        [
          { ...subscription(), endpoint: 'http://push.example/abc' },
          REMINDER_MESSAGES.endpointNotUrl,
        ],
        [
          { ...subscription(), endpoint: 'https://localhost/abc' },
          REMINDER_MESSAGES.endpointNotUrl,
        ],
        [
          { ...subscription(), endpoint: 'https://evil.example/abc' },
          REMINDER_MESSAGES.endpointNotPushService,
        ],
        [{ endpoint: subscription().endpoint }, REMINDER_MESSAGES.keysMissing],
        [{ ...subscription(), keys: { p256dh: 'x' } }, REMINDER_MESSAGES.keysMissing],
        [
          { ...subscription(), keys: { p256dh: 'x'.repeat(201), auth: 'y' } },
          REMINDER_MESSAGES.keyTooLong,
        ],
      ] as const
      for (const [body, message] of cases) {
        const response = await request(server).put('/reminders/subscription').send(body).expect(400)
        // A nested field's message starts with its path ("keys.").
        expect(response.body.message).toHaveLength(1)
        expect(response.body.message[0]).toContain(message)
      }
      expect(subscriptions.rows).toHaveLength(0)
    })

    it('answers 503 when reminders are not set up on the server', async () => {
      publicKey = null
      const response = await request(app.getHttpServer())
        .put('/reminders/subscription')
        .send(subscription())
        .expect(503)
      expect(response.body.message).toBe(REMINDER_MESSAGES.notSetUp)
      expect(subscriptions.rows).toHaveLength(0)
    })

    it('needs a signed-in person', async () => {
      session.user = null
      await request(app.getHttpServer())
        .put('/reminders/subscription')
        .send(subscription())
        .expect(401)
    })
  })

  describe('DELETE /reminders/subscription', () => {
    it("forgets the browser's subscription", async () => {
      await subscribe('phone')
      await subscribe('laptop')
      await request(app.getHttpServer())
        .delete('/reminders/subscription')
        .send({ endpoint: subscription('phone').endpoint })
        .expect(204)
      expect(subscriptions.rows.map((row) => row.endpoint)).toEqual([
        subscription('laptop').endpoint,
      ])
    })

    it("leaves someone else's subscription alone, and still answers 204", async () => {
      await subscribe('phone')
      session.signInAsNewUser('Bob')
      await request(app.getHttpServer())
        .delete('/reminders/subscription')
        .send({ endpoint: subscription('phone').endpoint })
        .expect(204)
      expect(subscriptions.rows).toHaveLength(1)
    })
  })

  describe('sending reminders', () => {
    it('sends one reminder to each device of someone with words due', async () => {
      await subscribe('phone')
      await subscribe('laptop')
      await addDueWords(8)
      await addDueWords(5, 2 * HOUR) // not due yet

      await service.sendDueReminders()

      expect(sent.map((item) => item.target.endpoint)).toEqual([
        subscription('phone').endpoint,
        subscription('laptop').endpoint,
      ])
      expect(sent[0].message).toEqual({
        title: 'Time to review',
        body: '8 words are waiting — about 3 minutes',
        url: '/app/review',
      })
      expect(subscriptions.rows.every((row) => row.lastRemindedDue === 8)).toBe(true)
      expect(subscriptions.rows[0].lastRemindedAt).toEqual(now)
    })

    it('reminds nobody who has nothing due, and only counts their own words', async () => {
      await subscribe()
      // Bob has words due, but no reminders turned on.
      const bob = session.addUser('Bob')
      await addDueWords(3, -HOUR, bob.id)
      await addDueWords(2, 2 * HOUR)

      await service.sendDueReminders()
      expect(sent).toEqual([])
    })

    it('does not remind again about the same words, but does once more come due', async () => {
      await subscribe()
      await addDueWords(4)
      await service.sendDueReminders()
      expect(sent).toHaveLength(1)

      // An hour later, and six hours later with the same words: nothing.
      now = new Date(now.getTime() + HOUR)
      await service.sendDueReminders()
      now = new Date(now.getTime() + 5 * HOUR)
      await service.sendDueReminders()
      expect(sent).toHaveLength(1)

      // One more word has come due by then: a new reminder.
      await addDueWords(1, -MINUTE)
      await service.sendDueReminders()
      expect(sent).toHaveLength(2)
      expect(sent[1].message.body).toBe('5 words are waiting — about 2 minutes')
    })

    it('reminds a device that subscribed later only with the rest of the person’s devices', async () => {
      await subscribe('phone')
      await addDueWords(4)
      await service.sendDueReminders()
      // A new device an hour later does not start the clock over.
      now = new Date(now.getTime() + HOUR)
      await subscribe('laptop')
      await service.sendDueReminders()
      expect(sent).toHaveLength(1)
    })

    it('does not remind someone who reviewed in the last hour', async () => {
      await subscribe()
      await addDueWords(4)
      await reviewAt(new Date(now.getTime() - 20 * MINUTE))
      await service.sendDueReminders()
      expect(sent).toEqual([])
    })

    it('reminds again after a review once words are due again', async () => {
      await subscribe()
      await addDueWords(4)
      await service.sendDueReminders()
      await reviewAt(new Date(now.getTime() + 30 * MINUTE))
      now = new Date(now.getTime() + 6 * HOUR)
      await service.sendDueReminders()
      expect(sent).toHaveLength(2)
    })

    it('sends nothing at night', async () => {
      await subscribe()
      await addDueWords(4)
      now = new Date(2026, 2, 10, 23, 30)
      await service.sendDueReminders()
      expect(sent).toEqual([])
    })

    it('deletes a subscription the push service says is gone, and keeps the others', async () => {
      await subscribe('phone')
      await subscribe('old-laptop')
      await addDueWords(2)
      outcomes.set(subscription('old-laptop').endpoint, 'gone')

      await service.sendDueReminders()
      expect(subscriptions.rows.map((row) => row.endpoint)).toEqual([
        subscription('phone').endpoint,
      ])
      expect(subscriptions.rows[0].lastRemindedDue).toBe(2)
    })

    it('tries again next time when no device could be reached', async () => {
      await subscribe('phone')
      await addDueWords(2)
      outcomes.set(subscription('phone').endpoint, 'failed')
      await service.sendDueReminders()
      expect(subscriptions.rows[0].lastRemindedAt).toBeNull()

      outcomes.clear()
      now = new Date(now.getTime() + 15 * MINUTE)
      await service.sendDueReminders()
      expect(sent).toHaveLength(2)
      expect(subscriptions.rows[0].lastRemindedAt).toEqual(now)
    })

    it('sends nothing when reminders are not set up', async () => {
      await subscribe()
      await addDueWords(2)
      publicKey = null
      await service.sendDueReminders()
      expect(sent).toEqual([])
    })

    it('stops before the next person once asked to stop, and reaches them next time', async () => {
      await subscribe('phone')
      await addDueWords(2)
      session.signInAsNewUser('Bob')
      await subscribe('bob-phone')
      await addDueWords(3, -HOUR, session.user!.id)
      // The server starts shutting down while the first person's reminder is on its way.
      const stop = new AbortController()
      onSend = () => stop.abort()

      await service.sendDueReminders(stop.signal)
      expect(sent.map((item) => item.target.endpoint)).toEqual([subscription('phone').endpoint])

      await service.sendDueReminders()
      expect(sent.map((item) => item.target.endpoint)).toEqual([
        subscription('phone').endpoint,
        subscription('bob-phone').endpoint,
      ])
    })

    it('goes on with the next person when one person’s reminder throws', async () => {
      const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
      await subscribe('broken')
      await addDueWords(2)
      session.signInAsNewUser('Bob')
      await subscribe('bob-phone')
      await addDueWords(3, -HOUR, session.user!.id)

      await service.sendDueReminders()
      expect(sent.map((item) => item.target.endpoint)).toEqual([
        subscription('broken').endpoint,
        subscription('bob-phone').endpoint,
      ])
      expect(error).toHaveBeenCalledTimes(1)
      error.mockRestore()
    })
  })
})
