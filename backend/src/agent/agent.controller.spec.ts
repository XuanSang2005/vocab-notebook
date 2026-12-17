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

describe('the agent routes', () => {
  let app: INestApplication
  let database: FakeDatabase
  /** Who the requests come from: signed in by default. */
  let session: TestSession

  beforeEach(async () => {
    create.mockReset()
    database = new FakeDatabase()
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

  const chat = (body: object) => request(app.getHttpServer()).post('/agent/chat').send(body)
  const check = (body: object) => request(app.getHttpServer()).post('/agent/check-word').send(body)
  const fill = (body: object) => request(app.getHttpServer()).post('/agent/fill-word').send(body)

  describe('POST /agent/chat', () => {
    it('answers with the text of the AI reply', async () => {
      create.mockResolvedValue(answer('  It means the smell of rain.  '))

      const response = await chat({ messages: [{ role: 'user', content: 'petrichor?' }] })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ reply: 'It means the smell of rain.' })
    })

    it('sends the conversation, Penny’s instructions and the notebook', async () => {
      // The topics and words routes are not mounted in this test; rows go in through the services.
      const topics = app.get(TopicsService)
      const words = app.get(WordsService)
      const userId = session.user!.id
      const topic = await topics.create(userId, { name: 'Travel' })
      await words.create(userId, {
        term: 'layover',
        meaning: 'A short stop between flights.',
        example: 'A six-hour layover.',
        tags: [],
        topicId: topic.id,
      })
      await words.create(userId, { term: 'giddy', meaning: 'Dizzy with happiness.', tags: [] })
      create.mockResolvedValue(answer('Sure.'))

      await chat({
        messages: [
          { role: 'user', content: 'Quiz me' },
          { role: 'assistant', content: 'What is a layover?' },
          { role: 'user', content: 'A stop between flights' },
        ],
      })

      const sent = create.mock.calls[0][0]
      expect(sent.model).toBe('claude-haiku-5-5')
      expect(sent.messages).toEqual([
        { role: 'user', content: 'Quiz me' },
        { role: 'assistant', content: 'What is a layover?' },
        { role: 'user', content: 'A stop between flights' },
      ])
      expect(systemText(sent)).toContain('You are Penny')
      expect(systemText(sent)).toContain('Stay on that subject')
      expect(systemText(sent)).toContain(
        'Topic: Travel\n- layover: A short stop between flights. (example: A six-hour layover.)',
      )
      expect(systemText(sent)).toContain('Words without a topic:\n- giddy: Dizzy with happiness.')
    })

    it('never sends another user’s topics or words to the AI', async () => {
      const topics = app.get(TopicsService)
      const words = app.get(WordsService)
      await words.create(session.user!.id, {
        term: 'giddy',
        meaning: 'Dizzy with happiness.',
        tags: [],
      })
      const bob = session.addUser('Bob')
      const bobsTopic = await topics.create(bob.id, { name: 'Cooking' })
      await words.create(bob.id, {
        term: 'braise',
        meaning: 'To cook slowly in liquid.',
        tags: [],
        topicId: bobsTopic.id,
      })
      await words.create(bob.id, { term: 'secret', meaning: 'Bob’s private word.', tags: [] })
      create.mockResolvedValue(answer('Sure.'))

      const response = await chat({ messages: [{ role: 'user', content: 'Quiz me' }] })

      expect(response.status).toBe(200)
      const system = systemText(create.mock.calls[0][0])
      expect(system).toContain('giddy')
      expect(system).not.toMatch(/Cooking|braise|secret|Bob/)
    })

    it('answers 401 to a signed-out visitor and never calls the AI', async () => {
      session.user = null

      const response = await chat({ messages: [{ role: 'user', content: 'hi' }] })

      expect(response.status).toBe(401)
      expect(create).not.toHaveBeenCalled()
    })

    it('sends only the newest messages, starting from one the user wrote', async () => {
      create.mockResolvedValue(answer('Ok.'))
      const messages = Array.from({ length: 51 }, (_, i) => ({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `message ${i}`,
      }))

      await chat({ messages })

      const sent = create.mock.calls[0][0].messages
      // The newest 40 would start with an assistant message (11); it is dropped.
      expect(sent[0]).toEqual({ role: 'user', content: 'message 12' })
      expect(sent.at(-1)).toEqual({ role: 'user', content: 'message 50' })
    })

    it('says it cannot help when the AI declines', async () => {
      create.mockResolvedValue({ stop_reason: 'refusal', content: [] })

      const response = await chat({ messages: [{ role: 'user', content: 'something' }] })

      expect(response.status).toBe(200)
      expect(response.body.reply).toMatch(/cannot help with that/)
    })

    it.each([
      ['no messages field', {}, 'Messages are required.'],
      ['messages not a list', { messages: 'hi' }, 'Messages must be a list.'],
      ['an empty list', { messages: [] }, 'Send at least one message.'],
      [
        'an unknown role',
        { messages: [{ role: 'system', content: 'x' }] },
        'Each message must come from "user" or "assistant".',
      ],
      [
        'an empty message',
        { messages: [{ role: 'user', content: '' }] },
        'A message must not be empty.',
      ],
      [
        'a message that is too long',
        { messages: [{ role: 'user', content: 'x'.repeat(4001) }] },
        'A message must be at most 4000 characters.',
      ],
      [
        'a conversation that ends with the assistant',
        {
          messages: [
            { role: 'user', content: 'hi' },
            { role: 'assistant', content: 'hello' },
          ],
        },
        'The last message must be from the user.',
      ],
      ['an unknown field', { messages: [{ role: 'user', content: 'hi' }], model: 'x' }, 'model'],
    ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
      const response = await chat(body)

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })

    it.each([
      [
        'a rejected key',
        new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()),
        503,
      ],
      [
        'a rate limit',
        new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers()),
        503,
      ],
      ['no connection', new Anthropic.APIConnectionError({ message: 'offline' }), 503],
      [
        'an AI fault',
        new Anthropic.InternalServerError(500, undefined, 'oops', new Headers()),
        502,
      ],
    ])('answers %s without leaking the reason', async (_case, error, status) => {
      create.mockRejectedValue(error)

      const response = await chat({ messages: [{ role: 'user', content: 'hi' }] })

      expect(response.status).toBe(status)
      expect(JSON.stringify(response.body)).not.toMatch(/bad key|slow down|offline|oops/)
    })
  })

  describe('POST /agent/check-word', () => {
    const word = {
      term: 'have a huge impact on',
      meaning: 'change something alot',
      example: 'AI has a hug impact on the job market.',
    }

    it('returns the corrections the AI proposes', async () => {
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            issues: [
              {
                field: 'meaning',
                suggestion: 'change something a lot',
                note: '"a lot" is two words.',
              },
              {
                field: 'example',
                suggestion: 'AI has a huge impact on the job market.',
                note: '"hug" should be "huge".',
              },
            ],
          }),
        ),
      )

      const response = await check(word)

      expect(response.status).toBe(200)
      expect(response.body.issues).toEqual([
        { field: 'meaning', suggestion: 'change something a lot', note: '"a lot" is two words.' },
        {
          field: 'example',
          suggestion: 'AI has a huge impact on the job market.',
          note: '"hug" should be "huge".',
        },
      ])
      // The word goes to the AI as data, inside tags, with the proof-reading instructions.
      const sent = create.mock.calls[0][0]
      expect(systemText(sent)).toContain('You proof-read one entry')
      expect(sent.messages[0].content).toContain('<meaning>change something alot</meaning>')
      expect(sent.output_config.format.type).toBe('json_schema')
    })

    it('returns no corrections when the word is fine', async () => {
      create.mockResolvedValue(answer('{"issues":[]}'))

      const response = await check(word)

      expect(response.body).toEqual({ issues: [] })
    })

    it('drops anything that is not a usable correction', async () => {
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            issues: [
              { field: 'tags', suggestion: 'x', note: 'not a field we check' },
              { field: 'term', suggestion: 'have a huge impact on', note: 'same as typed' },
              { field: 'meaning', suggestion: '   ', note: 'empty' },
              { field: 'example', suggestion: 'First fix.', note: 'kept' },
              { field: 'example', suggestion: 'Second fix.', note: 'a second one for the field' },
              { field: 'example', suggestion: 42, note: 'not text' },
            ],
          }),
        ),
      )

      const response = await check(word)

      expect(response.body.issues).toEqual([
        { field: 'example', suggestion: 'First fix.', note: 'kept' },
      ])
    })

    it('never suggests an example for a word that has none', async () => {
      create.mockResolvedValue(
        answer('{"issues":[{"field":"example","suggestion":"An example.","note":"added"}]}'),
      )

      const response = await check({ term: 'giddy', meaning: 'Dizzy with happiness.' })

      expect(response.body).toEqual({ issues: [] })
    })

    it.each([
      ['an answer that is not JSON', answer('Looks fine to me!')],
      ['a declined request', { stop_reason: 'refusal', content: [] }],
      ['an answer cut off part-way', answer('{"issues":[{"field":"term"', 'max_tokens')],
    ])('treats %s as nothing to report', async (_case, reply) => {
      create.mockResolvedValue(reply)

      const response = await check(word)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ issues: [] })
    })

    it('answers 401 to a signed-out visitor and never calls the AI', async () => {
      session.user = null

      const response = await check(word)

      expect(response.status).toBe(401)
      expect(create).not.toHaveBeenCalled()
    })

    it('checks the word the same way saving does', async () => {
      const response = await check({ term: '  ', meaning: 'x' })

      expect(response.status).toBe(400)
      expect(response.body.message).toContain('Term must not be empty.')
      expect(create).not.toHaveBeenCalled()
    })
  })

  describe('POST /agent/fill-word', () => {
    const giveUp = {
      isEnglish: true,
      meaningVi: 'từ bỏ',
      example: 'She never gives up, even when things get hard.',
      ipa: '/ɡɪv ˈʌp/',
      partOfSpeech: 'phrasal-verb',
      alternatives: ['đầu hàng', 'bỏ (thói quen)'],
    }

    it('returns the meaning, example, IPA and part of speech the AI proposes', async () => {
      create.mockResolvedValue(answer(JSON.stringify(giveUp)))

      const response = await fill({ term: '  give up ' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        meaningVi: 'từ bỏ',
        example: 'She never gives up, even when things get hard.',
        ipa: '/ɡɪv ˈʌp/',
        partOfSpeech: 'phrasal-verb',
        alternatives: ['đầu hàng', 'bỏ (thói quen)'],
      })
      // The term goes to the AI as data, inside tags, with the fill-in instructions and schema.
      const sent = create.mock.calls[0][0]
      expect(sent.model).toBe('claude-haiku-5-5')
      expect(systemText(sent)).toContain('Vietnamese learner of English')
      expect(sent.messages).toEqual([{ role: 'user', content: '<term>give up</term>' }])
      expect(sent.output_config.format.type).toBe('json_schema')
      expect(sent.output_config.format.schema.properties.partOfSpeech.enum).toContain('idiom')
    })

    it('sends what the learner wrote, so Penny keeps to that sense', async () => {
      create.mockResolvedValue(answer(JSON.stringify({ ...giveUp, meaningVi: 'đầu hàng' })))

      await fill({
        term: 'give up',
        context: { meaning: ' surrender ', example: '', partOfSpeech: 'Phrasal-Verb' },
      })

      const content = create.mock.calls[0][0].messages[0].content
      expect(content).toBe(
        '<term>give up</term>\n<learner_meaning>surrender</learner_meaning>\n<learner_part_of_speech>phrasal-verb</learner_part_of_speech>',
      )
    })

    it('tidies the answer up: trims, adds IPA slashes, cuts to the limits, drops repeats', async () => {
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            isEnglish: true,
            meaningVi: `  ${'á'.repeat(600)}  `,
            example: ' Give it a try. ',
            ipa: 'ɡɪv ˈʌp',
            partOfSpeech: 'gerund',
            alternatives: ['b'.repeat(100), ' x ', 'X', '', 42, 'y', 'z'],
          }),
        ),
      )

      const response = await fill({ term: 'give up', context: { partOfSpeech: 'verb' } })

      expect(response.status).toBe(200)
      expect(response.body.meaningVi).toBe('á'.repeat(500))
      expect(response.body.example).toBe('Give it a try.')
      expect(response.body.ipa).toBe('/ɡɪv ˈʌp/')
      // Not in the list: the learner's own part of speech is used instead.
      expect(response.body.partOfSpeech).toBe('verb')
      // Each is cut to 80 characters; repeats and non-text are dropped; at most three.
      expect(response.body.alternatives).toEqual(['b'.repeat(80), 'x', 'y'])
    })

    it('leaves out alternatives when none is new and uses "other" for an unknown part of speech', async () => {
      // The only alternative repeats the main meaning.
      create.mockResolvedValue(
        answer(JSON.stringify({ ...giveUp, partOfSpeech: 'gerund', alternatives: [' Từ bỏ '] })),
      )

      const response = await fill({ term: 'give up' })

      expect(response.body.partOfSpeech).toBe('other')
      expect(response.body).not.toHaveProperty('alternatives')
    })

    it('suggests the key words of a phrase when they are words of the term', async () => {
      create.mockResolvedValue(
        answer(JSON.stringify({ ...giveUp, meaningVi: 'đạt chuẩn', focus: 'Meet' })),
      )

      const response = await fill({ term: 'meet hygiene standards' })

      expect(response.body.focus).toBe('meet')
      expect(create.mock.calls[0][0].output_config.format.schema.required).toContain('focus')
    })

    it.each([
      ['not words of the term', 'meet hygiene standards', 'reach'],
      ['for a single word', 'serendipity', 'serendipity'],
      ['empty', 'give up', ''],
    ])('leaves out key words that are %s', async (_description, term, focus) => {
      create.mockResolvedValue(answer(JSON.stringify({ ...giveUp, focus })))

      const response = await fill({ term })

      expect(response.status).toBe(200)
      expect(response.body).not.toHaveProperty('focus')
    })

    it('answers 422 when the AI judges the term not to be English', async () => {
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            isEnglish: false,
            meaningVi: '',
            example: '',
            ipa: '',
            partOfSpeech: 'other',
            alternatives: [],
          }),
        ),
      )

      const response = await fill({ term: 'xin chào' })

      expect(response.status).toBe(422)
      expect(response.body.message).toMatch(/does not look like an English word or phrase/)
    })

    it.each([
      ['another script', '你好'],
      ['emoji', '🙂🙂'],
      ['only digits and punctuation', '123 !!'],
    ])('answers 422 for %s without calling the AI', async (_case, term) => {
      const response = await fill({ term })

      expect(response.status).toBe(422)
      expect(response.body.message).toMatch(/does not look like an English word or phrase/)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 401 to a signed-out visitor and never calls the AI', async () => {
      session.user = null

      const response = await fill({ term: 'give up' })

      expect(response.status).toBe(401)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 422 when the AI declines', async () => {
      create.mockResolvedValue({ stop_reason: 'refusal', content: [] })

      const response = await fill({ term: 'give up' })

      expect(response.status).toBe(422)
      expect(response.body.message).toBe('Penny cannot fill in that one. Try another word.')
    })

    it.each([
      ['an answer that is not JSON', answer('give up means từ bỏ')],
      ['JSON that is not an object', answer('"từ bỏ"')],
      ['an answer without a meaning', answer(JSON.stringify({ ...giveUp, meaningVi: '  ' }))],
      ['an answer without an example', answer(JSON.stringify({ ...giveUp, example: 7 }))],
      ['an answer cut off part-way', answer('{"isEnglish":true,"meaningVi":"từ', 'max_tokens')],
    ])('answers 502 for %s', async (_case, reply) => {
      create.mockResolvedValue(reply)

      const response = await fill({ term: 'give up' })

      expect(response.status).toBe(502)
      expect(response.body.message).toBe(
        'Penny could not fill in this word. Try again in a moment.',
      )
    })

    it.each([
      [
        'a rejected key',
        new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()),
        503,
      ],
      [
        'a rate limit',
        new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers()),
        503,
      ],
      ['no connection', new Anthropic.APIConnectionError({ message: 'offline' }), 503],
      [
        'an AI fault',
        new Anthropic.InternalServerError(500, undefined, 'oops', new Headers()),
        502,
      ],
    ])('answers %s without leaking the reason', async (_case, error, status) => {
      create.mockRejectedValue(error)

      const response = await fill({ term: 'give up' })

      expect(response.status).toBe(status)
      expect(JSON.stringify(response.body)).not.toMatch(/bad key|slow down|offline|oops/)
    })

    it.each([
      ['no term', {}, 'Term is required.'],
      ['a term that is not text', { term: 5 }, 'Term must be text.'],
      ['an empty term', { term: '   ' }, 'Term must not be empty.'],
      ['a term that is too long', { term: 'a'.repeat(81) }, 'Term must be at most 80 characters.'],
      [
        'a context that is not an object',
        { term: 'give up', context: 'surrender' },
        'Context must be an object',
      ],
      [
        'a context that is a list',
        { term: 'give up', context: ['surrender'] },
        'Context must be an object',
      ],
      [
        'an unknown part of speech',
        { term: 'give up', context: { partOfSpeech: 'gerund' } },
        'Part of speech must be one of',
      ],
      [
        'a meaning that is too long',
        { term: 'give up', context: { meaning: 'a'.repeat(501) } },
        'Meaning must be at most 500 characters.',
      ],
      ['an unknown field', { term: 'give up', model: 'x' }, 'model'],
      ['an unknown context field', { term: 'give up', context: { tags: [] } }, 'tags'],
    ])('rejects %s with 400 and never calls the AI', async (_case, body, message) => {
      const response = await fill(body)

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })
  })
  describe('POST /agent/practice-questions', () => {
    const practice = (body: object) =>
      request(app.getHttpServer()).post('/agent/practice-questions').send(body)

    /** One of the signed-in user's words. */
    async function addWord(fields: {
      term: string
      meaning: string
      example?: string
      focus?: string
    }) {
      return app.get(WordsService).create(session.user!.id, { tags: [], ...fields })
    }

    /** An item of the AI's answer, every field empty but those given. */
    const item = (fields: object) => ({
      sentence: '',
      answer: '',
      correct: '',
      correctNote: '',
      wrong: [],
      vietnamese: '',
      reference: '',
      question: '',
      ...fields,
    })

    it('returns the questions the AI wrote, one per item, in the order asked', async () => {
      const keepUp = await addWord({
        term: 'keep up with',
        meaning: 'stay up to date',
        example: 'I read the news to keep up with technology.',
      })
      const hood = await addWord({ term: 'under the hood', meaning: 'how it works inside' })
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              item({
                index: 1,
                correct: 'The app looks simple, but a lot happens under the hood.',
                correctNote: 'Đúng: "under the hood" là phần bên trong.',
                wrong: [
                  { sentence: 'She put her keys under the hood of the table.', why: 'Sai nghĩa.' },
                  { sentence: 'He explained the hood under of the app.', why: 'Sai trật tự.' },
                ],
              }),
              item({
                index: 0,
                sentence: 'She reads blogs every day to keep up with new phones.',
                answer: 'keep up with',
              }),
              item({ index: 2, vietnamese: 'Tôi cố theo kịp tin tức.', reference: 'x' }),
            ],
          }),
        ),
      )

      const response = await practice({
        items: [
          { wordId: keepUp.id, kind: 'context-blank' },
          { wordId: hood.id, kind: 'pick-usage' },
        ],
      })

      expect(response.status).toBe(200)
      const [blank, usage] = response.body.questions
      expect(response.body.questions).toHaveLength(2)
      expect(blank).toEqual({
        wordId: keepUp.id,
        kind: 'context-blank',
        parts: ['She reads blogs every day to ', ' new phones.'],
        answer: 'keep up with',
      })
      expect(usage.wordId).toBe(hood.id)
      expect(usage.kind).toBe('pick-usage')
      expect(usage.options).toHaveLength(3)
      expect(usage.options[usage.answer].sentence).toBe(
        'The app looks simple, but a lot happens under the hood.',
      )

      // Both words go to the AI as data, with their place and kind, in one call.
      expect(create).toHaveBeenCalledTimes(1)
      const sent = create.mock.calls[0][0]
      expect(sent.model).toBe('claude-haiku-5-5')
      expect(systemText(sent)).toContain('never reuse the learner')
      expect(sent.messages[0].content).toBe(
        [
          '<item index="0" kind="context-blank">',
          '<term>keep up with</term>',
          '<meaning>stay up to date</meaning>',
          '<learner_example>I read the news to keep up with technology.</learner_example>',
          '</item>',
          '<item index="1" kind="pick-usage">',
          '<term>under the hood</term>',
          '<meaning>how it works inside</meaning>',
          '</item>',
        ].join('\n'),
      )
      expect(sent.output_config.format.type).toBe('json_schema')
    })

    it('leaves out a question that is not usable', async () => {
      const word = await addWord({
        term: 'layover',
        meaning: 'a short stop between flights',
        example: 'We had a long layover in Doha.',
      })
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              // The learner's own example again.
              item({ index: 0, sentence: 'We had a long  layover in Doha.', answer: 'layover' }),
              // The answer is not in the sentence.
              item({ index: 1, sentence: 'Our flight stopped in Doha.', answer: 'layover' }),
              // Only one wrong sentence.
              item({
                index: 2,
                correct: 'A two-hour layover.',
                wrong: [{ sentence: 'I layover.', why: 'Sai.' }],
              }),
              // A translation without its reference.
              item({ index: 3, vietnamese: 'Chúng tôi dừng ở Doha.' }),
            ],
          }),
        ),
      )

      const response = await practice({
        items: [
          { wordId: word.id, kind: 'context-blank' },
          { wordId: word.id, kind: 'context-blank' },
          { wordId: word.id, kind: 'pick-usage' },
          { wordId: word.id, kind: 'translate' },
        ],
      })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([])
    })

    it('blanks only the fixed part of a pattern word, never the words put in its slots', async () => {
      const word = await addWord({
        term: 'care more about A than B',
        meaning: 'think A is more important than B',
      })
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              item({
                index: 0,
                sentence:
                  'Honestly, my grandmother cares more about her garden than about the news.',
                answer: 'cares more about her garden than about the news',
              }),
              item({
                index: 1,
                sentence: 'My brother cares more about football than his exams.',
                answer: 'cares more about',
              }),
            ],
          }),
        ),
      )

      const response = await practice({
        items: [
          { wordId: word.id, kind: 'context-blank' },
          { wordId: word.id, kind: 'context-blank' },
        ],
      })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([
        {
          wordId: word.id,
          kind: 'context-blank',
          parts: ['My brother ', ' football than his exams.'],
          answer: 'cares more about',
        },
      ])
      expect(systemText(create.mock.calls[0][0])).toContain('longest fixed part')
    })

    it('blanks only the key words of a word that has some, in the form the sentence needs', async () => {
      const word = await addWord({
        term: 'meet hygiene standards',
        meaning: 'đạt tiêu chuẩn vệ sinh',
        focus: 'meet',
      })
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              item({
                index: 0,
                sentence: 'The café was closed because it failed to meet hygiene standards.',
                answer: 'meet hygiene standards',
              }),
              item({
                index: 1,
                sentence: 'At the meeting we learned the kitchen met hygiene standards.',
                answer: 'met',
              }),
            ],
          }),
        ),
      )

      const response = await practice({
        items: [
          { wordId: word.id, kind: 'context-blank' },
          { wordId: word.id, kind: 'context-blank' },
        ],
      })

      expect(response.status).toBe(200)
      // The whole phrase as the gap is turned away; "met" is cut out as a whole word only.
      expect(response.body.questions).toEqual([
        {
          wordId: word.id,
          kind: 'context-blank',
          parts: ['At the meeting we learned the kitchen ', ' hygiene standards.'],
          answer: 'met',
        },
      ])
      const sent = create.mock.calls[0][0]
      expect(sent.messages[0].content).toContain('<key_words>meet</key_words>')
      expect(systemText(sent)).toContain('they decide the answer')
    })

    it('writes a question for the learner to answer with the word, and a sample answer', async () => {
      const sleep = await addWord({
        term: "get a better night's sleep",
        meaning: 'ngủ ngon hơn',
      })
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              item({
                index: 0,
                question: ' What do you do when you want to rest well before an important day? ',
                reference: "I turn my phone off early to get a better night's sleep.",
              }),
            ],
          }),
        ),
      )

      const response = await practice({ items: [{ wordId: sleep.id, kind: 'answer-question' }] })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([
        {
          wordId: sleep.id,
          kind: 'answer-question',
          question: 'What do you do when you want to rest well before an important day?',
          sample: "I turn my phone off early to get a better night's sleep.",
        },
      ])
      const sent = create.mock.calls[0][0]
      expect(sent.messages[0].content).toContain('<item index="0" kind="answer-question">')
      expect(systemText(sent)).toContain('"answer-question"')
      expect(sent.output_config.format.schema.properties.items.items.required).toContain('question')
    })

    it('leaves out a question to answer that gives the word away or is no question', async () => {
      const word = await addWord({ term: 'meet hygiene standards', meaning: 'đạt chuẩn vệ sinh' })
      const sample = 'Our kitchen has to meet hygiene standards every day.'
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            items: [
              // The phrase itself is in the question: the learner would only copy it.
              item({
                index: 0,
                question: 'How does your kitchen meet hygiene standards?',
                reference: sample,
              }),
              // Not a question.
              item({
                index: 1,
                question: 'Tell me about the kitchen where you work.',
                reference: sample,
              }),
              // No sample answer.
              item({ index: 2, question: 'What does a restaurant kitchen need to pass a check?' }),
            ],
          }),
        ),
      )

      const response = await practice({
        items: [0, 1, 2].map(() => ({ wordId: word.id, kind: 'answer-question' })),
      })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([])
    })

    it('never asks about another user’s word', async () => {
      const theirs = await app.get(WordsService).create('00000000-0000-4000-8000-000000000000', {
        term: 'secret',
        meaning: 'not yours',
        tags: [],
      })

      const response = await practice({ items: [{ wordId: theirs.id, kind: 'translate' }] })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([])
      expect(create).not.toHaveBeenCalled()
    })

    it('returns no questions when the AI answer is cut off', async () => {
      const word = await addWord({ term: 'giddy', meaning: 'dizzy with happiness' })
      create.mockResolvedValue(answer('{"items":[{"index":0', 'max_tokens'))

      const response = await practice({ items: [{ wordId: word.id, kind: 'translate' }] })

      expect(response.status).toBe(200)
      expect(response.body.questions).toEqual([])
    })

    it('answers 503 when the AI cannot be reached', async () => {
      const word = await addWord({ term: 'giddy', meaning: 'dizzy with happiness' })
      create.mockRejectedValue(new Anthropic.APIConnectionError({ message: 'offline' }))

      const response = await practice({ items: [{ wordId: word.id, kind: 'translate' }] })

      expect(response.status).toBe(503)
    })

    it('answers 401 to a signed-out visitor and never calls the AI', async () => {
      session.user = null

      const response = await practice({
        items: [{ wordId: '00000000-0000-4000-8000-000000000001', kind: 'translate' }],
      })

      expect(response.status).toBe(401)
      expect(create).not.toHaveBeenCalled()
    })

    it.each([
      ['no items', {}, 'Items are required.'],
      ['an empty list', { items: [] }, 'Ask for at least one question.'],
      [
        'too many items',
        {
          items: Array.from({ length: 9 }, () => ({
            wordId: '00000000-0000-4000-8000-000000000001',
            kind: 'translate',
          })),
        },
        'Ask for at most 8 questions at a time.',
      ],
      [
        'an unknown kind',
        { items: [{ wordId: '00000000-0000-4000-8000-000000000001', kind: 'write-sentence' }] },
        'The kind must be one of: context-blank, pick-usage, translate, answer-question.',
      ],
      [
        'a word id that is not a uuid',
        { items: [{ wordId: 'abc', kind: 'translate' }] },
        'Each question needs the id of its word (wordId).',
      ],
    ])('answers 400 for %s', async (_case, body, message) => {
      const response = await practice(body)

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })
  })

  describe('POST /agent/grade-sentence', () => {
    const gradeSentence = (body: object) =>
      request(app.getHttpServer()).post('/agent/grade-sentence').send(body)

    async function keepUp() {
      return app.get(WordsService).create(session.user!.id, {
        term: 'keep up with',
        meaning: 'stay up to date',
        tags: [],
      })
    }

    it('returns the verdict, the note and a better version', async () => {
      const word = await keepUp()
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            verdict: 'minor',
            feedback: ' Dùng đúng "keep up with", nhưng thiếu "the". ',
            better: 'I read blogs to keep up with the news.',
          }),
        ),
      )

      const response = await gradeSentence({
        wordId: word.id,
        kind: 'write-sentence',
        answer: '  I read blogs to keep up with news. ',
      })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        verdict: 'minor',
        feedback: 'Dùng đúng "keep up with", nhưng thiếu "the".',
        better: 'I read blogs to keep up with the news.',
      })
      const sent = create.mock.calls[0][0]
      expect(systemText(sent)).toContain('You grade one answer')
      expect(sent.messages[0].content).toBe(
        [
          '<term>keep up with</term>',
          '<meaning>stay up to date</meaning>',
          '<task>write-sentence</task>',
          '<learner_sentence>I read blogs to keep up with news.</learner_sentence>',
        ].join('\n'),
      )
    })

    it('sends the Vietnamese sentence of a translation, and drops a "better" that changes nothing', async () => {
      const word = await keepUp()
      create.mockResolvedValue(
        answer(
          JSON.stringify({
            verdict: 'correct',
            feedback: 'Rất tốt.',
            better: 'I try to keep up with the news.',
          }),
        ),
      )

      const response = await gradeSentence({
        wordId: word.id,
        kind: 'translate',
        answer: 'I try to keep up with the news.',
        source: 'Tôi cố theo kịp tin tức.',
      })

      expect(response.body).toEqual({ verdict: 'correct', feedback: 'Rất tốt.', better: '' })
      expect(create.mock.calls[0][0].messages[0].content).toContain(
        '<task>translate</task>\n<vietnamese>Tôi cố theo kịp tin tức.</vietnamese>',
      )
    })

    it('sends the question an answer answers', async () => {
      const word = await keepUp()
      create.mockResolvedValue(
        answer(JSON.stringify({ verdict: 'correct', feedback: 'Tốt lắm.', better: '' })),
      )

      const response = await gradeSentence({
        wordId: word.id,
        kind: 'answer-question',
        answer: 'I follow a few blogs to keep up with the news.',
        source: 'How do you stay informed about what happens in the world?',
      })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ verdict: 'correct', feedback: 'Tốt lắm.', better: '' })
      const sent = create.mock.calls[0][0]
      expect(systemText(sent)).toContain('"answer-question"')
      expect(sent.messages[0].content).toContain(
        '<task>answer-question</task>\n<question>How do you stay informed about what happens in the world?</question>',
      )
    })

    it('answers 404 for a word the user does not have, without calling the AI', async () => {
      const response = await gradeSentence({
        wordId: '00000000-0000-4000-8000-000000000001',
        kind: 'write-sentence',
        answer: 'Hello.',
      })

      expect(response.status).toBe(404)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 422 when the AI declines', async () => {
      const word = await keepUp()
      create.mockResolvedValue({ stop_reason: 'refusal', content: [] })

      const response = await gradeSentence({
        wordId: word.id,
        kind: 'write-sentence',
        answer: 'Hi.',
      })

      expect(response.status).toBe(422)
    })

    it.each([
      ['not JSON', answer('correct')],
      [
        'an unknown verdict',
        answer(JSON.stringify({ verdict: 'great', feedback: 'x', better: '' })),
      ],
      ['no feedback', answer(JSON.stringify({ verdict: 'correct', feedback: ' ', better: '' }))],
      ['an answer cut off', answer('{"verdict":"corr', 'max_tokens')],
    ])('answers 502 for %s', async (_case, reply) => {
      const word = await keepUp()
      create.mockResolvedValue(reply)

      const response = await gradeSentence({
        wordId: word.id,
        kind: 'write-sentence',
        answer: 'Hi.',
      })

      expect(response.status).toBe(502)
      expect(response.body.message).toBe(
        'The helper could not grade this sentence. Try again in a moment.',
      )
    })

    it.each([
      ['an empty sentence', { kind: 'write-sentence', answer: '   ' }, 'Write a sentence first.'],
      [
        'a translation without its Vietnamese sentence',
        { kind: 'translate', answer: 'I try.' },
        'A translation needs the Vietnamese sentence it translates (source).',
      ],
      [
        'an answer without its question',
        { kind: 'answer-question', answer: 'I read blogs.' },
        'An answer needs the question it answers (source).',
      ],
      [
        'a sentence that is too long',
        { kind: 'write-sentence', answer: 'a'.repeat(501) },
        'The sentence must be at most 500 characters.',
      ],
      [
        'a kind that is not graded',
        { kind: 'pick-usage', answer: 'I try.' },
        'The kind must be one of: translate, write-sentence, answer-question.',
      ],
    ])('answers 400 for %s', async (_case, fields, message) => {
      const response = await gradeSentence({
        wordId: '00000000-0000-4000-8000-000000000001',
        ...fields,
      })

      expect(response.status).toBe(400)
      expect([response.body.message].flat().join(' ')).toContain(message)
      expect(create).not.toHaveBeenCalled()
    })

    it('answers 401 to a signed-out visitor and never calls the AI', async () => {
      session.user = null

      const response = await gradeSentence({
        wordId: '00000000-0000-4000-8000-000000000001',
        kind: 'write-sentence',
        answer: 'Hi.',
      })

      expect(response.status).toBe(401)
      expect(create).not.toHaveBeenCalled()
    })
  })
})
