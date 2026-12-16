import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { FakeDatabase } from '../testing/fake-database'
import { FakeWordComparisonsRepository } from '../testing/fake-word-comparisons'
import { createTestSession, type TestSession } from '../testing/test-app'
import { Topic } from '../topics/topic.entity'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { WordsService } from '../words/words.service'
import { AI_CLIENT } from './ai-client'
import { CompareController } from './compare.controller'
import { COMPARE_MESSAGES } from './compare.rules'
import { CompareService } from './compare.service'
import { WordComparison } from './word-comparison.entity'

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

/** A good comparison of effect (first) and affect (second), as the AI would write it. */
const GOOD = {
  explanation: '"effect" là danh từ (kết quả); "affect" là động từ (ảnh hưởng đến).',
  first: { sentence: 'The new law had a big effect on prices.', answer: 'effect' },
  second: { sentence: 'The rain affected our plans for the weekend.', answer: 'affected' },
}

describe('POST /agent/compare-words (Penny’s comparison card)', () => {
  let app: INestApplication
  let database: FakeDatabase
  let comparisons: FakeWordComparisonsRepository
  let session: TestSession
  let effect: Word
  let affect: Word

  beforeEach(async () => {
    create.mockReset()
    database = new FakeDatabase()
    comparisons = new FakeWordComparisonsRepository()
    session = createTestSession(database)
    const moduleRef = await Test.createTestingModule({
      controllers: [CompareController],
      providers: [
        ...session.providers,
        CompareService,
        WordsService,
        { provide: getRepositoryToken(Topic), useValue: database.topics },
        { provide: getRepositoryToken(Word), useValue: database.words },
        { provide: getRepositoryToken(WordComparison), useValue: comparisons },
        // A fake AI, so these tests never call the real API (and need no key).
        { provide: AI_CLIENT, useValue: { messages: { create } } },
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()

    effect = await addWord('effect', 'kết quả, tác động (danh từ)')
    affect = await addWord('affect', 'ảnh hưởng đến (động từ)')
  })

  afterEach(async () => {
    await app.close()
  })

  async function addWord(term: string, meaning: string, userId = session.user!.id) {
    return database.words.save(
      database.words.create({ userId, term, meaning, example: null, tags: [], topicId: null }),
    )
  }

  /** The AI's answer for the pair, with `first` being the word with the smaller id. */
  function aiAnswers(content: typeof GOOD = GOOD) {
    const effectFirst = effect.id < affect.id
    const shaped = effectFirst
      ? content
      : { explanation: content.explanation, first: content.second, second: content.first }
    create.mockResolvedValue(answer(JSON.stringify(shaped)))
  }

  const compare = (wordIds: unknown) =>
    request(app.getHttpServer()).post('/agent/compare-words').send({ wordIds })

  it('answers with Penny’s explanation and one example per word, in the order asked', async () => {
    aiAnswers()

    const response = await compare([effect.id, affect.id])

    expect(response.status).toBe(200)
    expect(response.body).toEqual({
      wordIds: [effect.id, affect.id],
      explanation: GOOD.explanation,
      examples: [
        { wordId: effect.id, ...GOOD.first },
        { wordId: affect.id, ...GOOD.second },
      ],
    })
    const sent = create.mock.calls[0][0]
    expect(sent.system).toContain('Vietnamese')
    expect(sent.messages[0].content).toContain('<term>effect</term>')
    expect(sent.messages[0].content).toContain('<meaning>ảnh hưởng đến (động từ)</meaning>')
    expect(sent.output_config.format.type).toBe('json_schema')
  })

  it('keeps the card, so the next view (either way round) asks the AI nothing', async () => {
    aiAnswers()
    await compare([effect.id, affect.id])

    const again = await compare([affect.id, effect.id])

    expect(again.status).toBe(200)
    expect(create).toHaveBeenCalledTimes(1)
    expect(comparisons.rows).toHaveLength(1)
    expect(again.body.wordIds).toEqual([affect.id, effect.id])
    expect(again.body.examples.map((one: { wordId: string }) => one.wordId)).toEqual([
      affect.id,
      effect.id,
    ])
  })

  it('writes a new card when either word’s term or meaning changed', async () => {
    aiAnswers()
    await compare([effect.id, affect.id])
    await database.words.update({ id: affect.id }, { meaning: 'giả vờ, làm ra vẻ' })

    await compare([effect.id, affect.id])

    expect(create).toHaveBeenCalledTimes(2)
    expect(comparisons.rows).toHaveLength(1)
    expect(create.mock.calls[1][0].messages[0].content).toContain('giả vờ, làm ra vẻ')
  })

  it('does not ask again when only the example or tags changed', async () => {
    aiAnswers()
    await compare([effect.id, affect.id])
    await database.words.update({ id: affect.id }, { example: 'It affects me.', tags: ['x'] })

    await compare([effect.id, affect.id])

    expect(create).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'an example that does not contain its word',
      { first: { sentence: 'No word.', answer: 'effect' } },
    ],
    ['an empty explanation', { explanation: '  ' }],
    [
      'an example using the other word',
      { first: { sentence: 'It will affect you.', answer: 'affect' } },
    ],
  ])('answers 502 and keeps nothing for %s', async (_description, change) => {
    aiAnswers({ ...GOOD, ...change } as typeof GOOD)

    const response = await compare([effect.id, affect.id])

    expect(response.status).toBe(502)
    expect(response.body.message).toBe(COMPARE_MESSAGES.badAnswer)
    expect(comparisons.rows).toEqual([])
  })

  it('answers 422 when the AI declines', async () => {
    create.mockResolvedValue(answer('', 'refusal'))

    const response = await compare([effect.id, affect.id])

    expect(response.status).toBe(422)
    expect(comparisons.rows).toEqual([])
  })

  it('answers 404 for another user’s word, without asking the AI', async () => {
    const bob = session.addUser('Bob')
    const bobs = await addWord('effort', 'nỗ lực', bob.id)

    const response = await compare([effect.id, bobs.id])

    expect(response.status).toBe(404)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ['not a list', 'abc'],
    ['one word', ['3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b']],
    ['not ids', ['a', 'b']],
  ])('answers 400 when wordIds is %s', async (_description, wordIds) => {
    const response = await compare(wordIds)
    expect(response.status).toBe(400)
  })

  it('answers 400 for the same word twice', async () => {
    const response = await compare([effect.id, effect.id])
    expect(response.status).toBe(400)
    expect(response.body.message).toBe(COMPARE_MESSAGES.sameWord)
  })
})
