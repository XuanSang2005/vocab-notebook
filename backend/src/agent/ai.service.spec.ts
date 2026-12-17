import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import Anthropic from '@anthropic-ai/sdk'
import request from 'supertest'
import { dayKeyIn } from '../progress/calendar'
import { FakeDatabase } from '../testing/fake-database'
import { FakeAiUsageRepository, fakeAiProviders } from '../testing/fake-ai'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { TopicsService } from '../topics/topics.service'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { AgentController } from './agent.controller'
import { AgentService } from './agent.service'
import { AI_MESSAGES } from './ai.rules'
import { AiService } from './ai.service'

/** What the fake AI was last asked, and what it answers next. */
const create = vi.fn()

/** An answer shaped like the API's, with the usage the API reports. */
const answer = (text: string) => ({
  model: 'claude-haiku-5-5',
  stop_reason: 'end_turn',
  content: [{ type: 'text', text }],
  usage: {
    input_tokens: 120,
    output_tokens: 45,
    cache_read_input_tokens: 900,
    cache_creation_input_tokens: 30,
  },
})

/** The words every request here works with. */
const word = { term: 'layover', meaning: 'A short stop between flights.', example: '' }

describe('the AI layer', () => {
  let app: INestApplication
  let database: FakeDatabase
  let session: TestSession
  let usage: FakeAiUsageRepository

  /** Starts the agent routes with `settings` as backend/.env. */
  async function start(settings: Record<string, string> = {}) {
    const moduleRef = await Test.createTestingModule({
      controllers: [AgentController],
      providers: [
        ...session.providers,
        AgentService,
        TopicsService,
        WordsService,
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(Word), useValue: database.words },
        ...fakeAiProviders(create, usage, settings),
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  }

  beforeEach(() => {
    create.mockReset()
    create.mockResolvedValue(answer('Sure.'))
    database = new FakeDatabase()
    session = createTestSession(database)
    usage = new FakeAiUsageRepository()
  })

  afterEach(async () => {
    await app?.close()
  })

  const chat = () =>
    request(app.getHttpServer())
      .post('/agent/chat')
      .send({ messages: [{ role: 'user', content: 'Quiz me' }] })
  const check = () => request(app.getHttpServer()).post('/agent/check-word').send(word)
  const today = () => dayKeyIn(undefined)(new Date())

  /** `count` calls already made today by the signed-in user. */
  async function madeToday(count: number) {
    for (let i = 0; i < count; i++) {
      await usage.insert({ userId: session.user!.id, feature: 'chat', day: today() })
    }
  }

  describe('the model', () => {
    it('is Claude Haiku 5.5 when AI_MODEL is not set', async () => {
      await start()

      await chat()

      expect(create.mock.calls[0][0].model).toBe('claude-haiku-5-5')
    })

    it('is AI_MODEL when it is set, for every feature', async () => {
      await start({ AI_MODEL: ' claude-sonnet-5-5 ' })

      await chat()
      await check()

      expect(create.mock.calls.map(([sent]) => sent.model)).toEqual([
        'claude-sonnet-5-5',
        'claude-sonnet-5-5',
      ])
      expect(app.get(AiService).model).toBe('claude-sonnet-5-5')
    })
  })

  describe('prompt caching', () => {
    it('caches the chat instructions, the notebook and the conversation', async () => {
      await start()
      await app.get(WordsService).create(session.user!.id, { ...word, tags: [] })

      await chat()

      const sent = create.mock.calls[0][0]
      // Two system blocks, each a cache breakpoint: the fixed instructions first, then the
      // notebook; and the top-level mark caches the conversation up to the last message.
      expect(sent.system).toHaveLength(2)
      expect(sent.system[0].text).toContain('You are Penny')
      expect(sent.system[1].text).toContain('- layover: A short stop between flights.')
      for (const block of sent.system) expect(block.cache_control).toEqual({ type: 'ephemeral' })
      expect(sent.cache_control).toEqual({ type: 'ephemeral' })
    })

    it('sends the same cached prefix for every message of a conversation', async () => {
      await start()

      await chat()
      await chat()

      expect(create.mock.calls[1][0].system).toEqual(create.mock.calls[0][0].system)
    })

    it('does not mark a system prompt too short to be cached', async () => {
      await start()

      await check()

      // The proof-reading instructions are below the minimum cacheable length.
      const sent = create.mock.calls[0][0]
      expect(typeof sent.system).toBe('string')
      expect(sent.cache_control).toBeUndefined()
    })
  })

  describe('usage', () => {
    it('records the tokens of every call, per user, feature and day', async () => {
      await start()

      await chat()
      await check()

      expect(usage.rows).toEqual([
        expect.objectContaining({
          userId: session.user!.id,
          feature: 'chat',
          model: 'claude-haiku-5-5',
          day: today(),
          inputTokens: 120,
          outputTokens: 45,
          cacheReadTokens: 900,
          cacheWriteTokens: 30,
        }),
        expect.objectContaining({ userId: session.user!.id, feature: 'check' }),
      ])
    })

    it('answers 503, not 500, when there is no AI key at all', async () => {
      // What the SDK throws when backend/.env has an empty ANTHROPIC_API_KEY, as a copy of
      // .env.example does, and the machine has no other credentials.
      await start()
      create.mockRejectedValue(new Anthropic.CredentialsError('No credentials found.'))

      const response = await chat()

      expect(response.status).toBe(503)
      expect(response.body.message).toBe(AI_MESSAGES.unavailable)
    })

    it('records nothing when the AI could not answer', async () => {
      await start()
      create.mockRejectedValue(new Error('boom'))

      await chat()

      expect(usage.rows).toEqual([])
    })

    it('still answers when the usage cannot be recorded', async () => {
      await start()
      usage.insert = async () => {
        throw new Error('the database is down')
      }

      const response = await chat()

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ reply: 'Sure.' })
    })
  })

  describe('the daily limit', () => {
    it('answers 429 with a friendly message, without asking the AI, once it is reached', async () => {
      await start({ AI_DAILY_CALL_LIMIT: '3' })
      await madeToday(3)

      const response = await chat()

      expect(response.status).toBe(429)
      expect(response.body.message).toBe(AI_MESSAGES.dailyLimit)
      expect(create).not.toHaveBeenCalled()
      expect(usage.rows).toHaveLength(3)
    })

    it('lets calls through until it is reached', async () => {
      await start({ AI_DAILY_CALL_LIMIT: '3' })
      await madeToday(2)

      expect((await chat()).status).toBe(200)
      expect((await check()).status).toBe(429)
    })

    it('counts only today’s calls, and only the user’s own', async () => {
      await start({ AI_DAILY_CALL_LIMIT: '2' })
      const other = session.addUser('Bob')
      await usage.insert({ userId: other.id, feature: 'chat', day: today() })
      await usage.insert({ userId: other.id, feature: 'chat', day: today() })
      await usage.insert({ userId: session.user!.id, feature: 'chat', day: '2020-01-01' })
      await usage.insert({ userId: session.user!.id, feature: 'chat', day: '2020-01-01' })

      expect((await chat()).status).toBe(200)
    })

    it('is 200 calls a day when AI_DAILY_CALL_LIMIT is not set', async () => {
      await start()
      await madeToday(199)

      expect((await chat()).status).toBe(200)
      expect((await chat()).status).toBe(429)
    })

    it('is no limit when AI_DAILY_CALL_LIMIT is 0', async () => {
      await start({ AI_DAILY_CALL_LIMIT: '0' })
      await madeToday(500)

      expect((await chat()).status).toBe(200)
    })

    it('falls back to the default when AI_DAILY_CALL_LIMIT is not a whole number', async () => {
      await start({ AI_DAILY_CALL_LIMIT: 'lots' })

      expect(app.get(AiService).dailyCalls).toBe(200)
    })
  })
})
