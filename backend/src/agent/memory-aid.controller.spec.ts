import Anthropic from '@anthropic-ai/sdk'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { fakeAiProviders, systemText } from '../testing/fake-ai'
import { FakeDatabase } from '../testing/fake-database'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { TopicsService } from '../topics/topics.service'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { AgentController } from './agent.controller'
import { AgentService } from './agent.service'

/**
 * POST /agent/memory-aid. Kept apart from agent.controller.spec.ts so the route's tests sit
 * together; the set-up is the same.
 */

/** What the fake AI was last asked, and what it answers next. */
const create = vi.fn()

/** An answer shaped like the API's, carrying `text`. */
const answer = (text: string, stop_reason = 'end_turn') => ({
  stop_reason,
  content: [
    { type: 'thinking', thinking: '' },
    { type: 'text', text },
  ],
})

const DECISION = {
  isEnglish: true,
  mnemonic: 'De-ci-sion: "đề xuất xong" là phải quyết định.',
  parts: [
    { part: 'de-', meaning: 'hẳn, dứt khoát' },
    { part: '-cis-', meaning: 'cắt' },
    { part: '-ion', meaning: '(hậu tố danh từ)' },
  ],
  collocations: ['make a decision', 'a tough decision', 'reach a decision'],
}

describe('POST /agent/memory-aid', () => {
  let app: INestApplication
  /** Who the requests come from: signed in by default. */
  let session: TestSession

  beforeEach(async () => {
    create.mockReset()
    const database = new FakeDatabase()
    session = createTestSession(database)
    const moduleRef = await Test.createTestingModule({
      controllers: [AgentController],
      providers: [
        ...session.providers,
        AgentService,
        TopicsService,
        WordsService,
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(Word), useValue: database.words },
        // A fake AI, so these tests never call the real API (and need no key).
        ...fakeAiProviders(create),
      ],
    }).compile()

    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  const suggest = (body: object) =>
    request(app.getHttpServer()).post('/agent/memory-aid').send(body)

  it('returns the memory trick, the word parts and the collocations the AI suggests', async () => {
    create.mockResolvedValue(answer(JSON.stringify(DECISION)))

    const response = await suggest({ term: '  decision ' })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      mnemonic: 'De-ci-sion: "đề xuất xong" là phải quyết định.',
      parts: DECISION.parts,
      collocations: ['make a decision', 'a tough decision', 'reach a decision'],
    })
    // The term goes to the AI as data, inside tags, with the instructions and the schema.
    const sent = create.mock.calls[0][0]
    expect(sent.model).toBe('claude-haiku-5-5')
    expect(systemText(sent)).toContain('Vietnamese learner of English')
    expect(systemText(sent)).toContain('An empty list is much better than a made-up split.')
    expect(sent.messages).toEqual([{ role: 'user', content: '<term>decision</term>' }])
    expect(sent.output_config.format.type).toBe('json_schema')
    expect(sent.output_config.format.schema.required).toEqual([
      'isEnglish',
      'mnemonic',
      'parts',
      'collocations',
    ])
  })

  it('sends what the learner knows, so Penny keeps to that sense', async () => {
    create.mockResolvedValue(answer(JSON.stringify(DECISION)))

    await suggest({
      term: 'decision',
      meaning: ' sự quyết định ',
      partOfSpeech: 'Noun',
      example: '',
    })

    expect(create.mock.calls[0][0].messages[0].content).toBe(
      '<term>decision</term>\n<learner_meaning>sự quyết định</learner_meaning>\n<learner_part_of_speech>noun</learner_part_of_speech>',
    )
  })

  it('leaves out a made-up word split and keeps the rest', async () => {
    create.mockResolvedValue(
      answer(JSON.stringify({ ...DECISION, parts: [{ part: 'deck-', meaning: 'boong tàu' }] })),
    )

    const response = await suggest({ term: 'decision' })

    expect(response.status).toBe(200)
    expect(response.body.parts).toEqual([])
    expect(response.body.collocations).toHaveLength(3)
  })

  it('answers 422 when the AI judges the term not to be English', async () => {
    create.mockResolvedValue(
      answer(JSON.stringify({ isEnglish: false, mnemonic: '', parts: [], collocations: [] })),
    )

    const response = await suggest({ term: 'xin chao' })

    expect(response.status).toBe(422)
    expect(response.body.message).toMatch(/does not look like an English word or phrase/)
  })

  it('answers 422 for text that cannot be English, without calling the AI', async () => {
    const response = await suggest({ term: '你好' })

    expect(response.status).toBe(422)
    expect(create).not.toHaveBeenCalled()
  })

  it('answers 422 when the AI declines', async () => {
    create.mockResolvedValue({ stop_reason: 'refusal', content: [] })

    const response = await suggest({ term: 'decision' })

    expect(response.status).toBe(422)
    expect(response.body.message).toBe(
      'Penny cannot suggest a memory aid for that one. Try another word.',
    )
  })

  it.each([
    ['an answer that is not JSON', answer('make a decision')],
    [
      'an answer with nothing usable',
      answer(JSON.stringify({ isEnglish: true, mnemonic: '', parts: [], collocations: ['x'] })),
    ],
    ['an answer cut off part-way', answer('{"isEnglish":true,"mnemonic":"De', 'max_tokens')],
  ])('answers 502 for %s', async (_case, reply) => {
    create.mockResolvedValue(reply)

    const response = await suggest({ term: 'decision' })

    expect(response.status).toBe(502)
    expect(response.body.message).toBe(
      'Penny could not think of a memory aid for this word. Try again in a moment.',
    )
  })

  it('answers 503 when the AI key is missing or rejected, without leaking the reason', async () => {
    create.mockRejectedValue(
      new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()),
    )

    const response = await suggest({ term: 'decision' })

    expect(response.status).toBe(503)
    expect(JSON.stringify(response.body)).not.toMatch(/bad key/)
  })

  it('answers 401 to a signed-out visitor and never calls the AI', async () => {
    session.user = null

    const response = await suggest({ term: 'decision' })

    expect(response.status).toBe(401)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ['no term', {}, 'Term is required.'],
    ['an empty term', { term: '   ' }, 'Term must not be empty.'],
    ['a term that is too long', { term: 'a'.repeat(81) }, 'Term must be at most 80 characters.'],
    [
      'an unknown part of speech',
      { term: 'decision', partOfSpeech: 'gerund' },
      'Part of speech must be one of',
    ],
    [
      'an example that is too long',
      { term: 'decision', example: 'a'.repeat(501) },
      'Example must be at most 500 characters.',
    ],
    ['an unknown field', { term: 'decision', notes: 'x' }, 'notes'],
  ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
    const response = await suggest(body)

    expect(response.status).toBe(400)
    expect([response.body.message].flat().join(' ')).toContain(message)
    expect(create).not.toHaveBeenCalled()
  })
})
