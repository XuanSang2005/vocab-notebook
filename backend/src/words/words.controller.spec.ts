import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { UUID_SHAPE } from '../testing/fake-database'
import { createTestApp } from '../testing/test-app'

/** A well-formed id that no word and no topic has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'
const MALFORMED_ID = 'not-a-uuid'

const PART_OF_SPEECH_MESSAGE =
  'Part of speech must be one of: noun, verb, adjective, adverb, pronoun, preposition, conjunction, interjection, phrase, idiom, phrasal-verb, other.'

const TAG_SHAPE_MESSAGE =
  'Each tag can only use letters and digits, with single hyphens between them (for example: phrasal-verb).'

/**
 * One field with a value that breaks one rule, and the message that must come back.
 * Every case is tried on both POST and PATCH.
 */
const brokenFields: Array<[description: string, field: object, message: string]> = [
  ['term is not text', { term: 123 }, 'Term must be text.'],
  ['term is only spaces', { term: '   ' }, 'Term must not be empty.'],
  [
    'term is longer than 80 characters',
    { term: 'a'.repeat(81) },
    'Term must be at most 80 characters.',
  ],
  ['meaning is not text', { meaning: ['a happy accident'] }, 'Meaning must be text.'],
  ['meaning is empty', { meaning: '' }, 'Meaning must not be empty.'],
  [
    'meaning is longer than 500 characters',
    { meaning: 'a'.repeat(501) },
    'Meaning must be at most 500 characters.',
  ],
  ['example is not text', { example: 5 }, 'Example must be text.'],
  [
    'example is longer than 500 characters',
    { example: 'a'.repeat(501) },
    'Example must be at most 500 characters.',
  ],
  ['ipa is not text', { ipa: 5 }, 'IPA must be text.'],
  [
    'ipa is longer than 80 characters',
    { ipa: 'a'.repeat(81) },
    'IPA must be at most 80 characters.',
  ],
  ['notes is not text', { notes: ['a', 'b'] }, 'Notes must be text.'],
  [
    'notes is longer than 1000 characters',
    { notes: 'a'.repeat(1001) },
    'Notes must be at most 1000 characters.',
  ],
  ['focus is not text', { focus: 5 }, 'Key words must be text.'],
  [
    'focus is longer than 80 characters',
    { focus: 'a'.repeat(81) },
    'Key words must be at most 80 characters.',
  ],
  ['partOfSpeech is not text', { partOfSpeech: 3 }, PART_OF_SPEECH_MESSAGE],
  ['partOfSpeech is not in the list', { partOfSpeech: 'gerund' }, PART_OF_SPEECH_MESSAGE],
  ['tags is not a list', { tags: 'noun' }, 'Tags must be a list.'],
  ['tags is null', { tags: null }, 'Tags must be a list.'],
  [
    'there are more than 8 tags',
    { tags: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9'] },
    'A word can have at most 8 tags.',
  ],
  ['a tag is not text', { tags: ['noun', 7] }, 'Each tag must be text.'],
  ['a tag has a space inside', { tags: ['two words'] }, TAG_SHAPE_MESSAGE],
  ['a tag has a double hyphen', { tags: ['phrasal--verb'] }, TAG_SHAPE_MESSAGE],
  ['a tag ends with a hyphen', { tags: ['verb-'] }, TAG_SHAPE_MESSAGE],
  ['a tag has two leading #', { tags: ['##noun'] }, TAG_SHAPE_MESSAGE],
  ['a tag is empty after clean-up', { tags: [' # '] }, TAG_SHAPE_MESSAGE],
  [
    'a tag is longer than 24 characters',
    { tags: ['a'.repeat(25)] },
    'Each tag must be at most 24 characters.',
  ],
  ['topicId is not text', { topicId: 5 }, 'That topic does not exist.'],
  ['topicId is not a uuid', { topicId: 'travel' }, 'That topic does not exist.'],
  ['topicId is the id of no topic', { topicId: MISSING_ID }, 'That topic does not exist.'],
]

describe('words API', () => {
  let app: INestApplication

  const validBody = {
    term: 'serendipity',
    meaning: 'a happy accident',
    example: 'Finding this cafe was pure serendipity.',
    tags: ['noun'],
  }

  /** Creates a word through the API and returns it as the API sent it back. */
  async function createWord(fields: object = {}): Promise<Record<string, unknown>> {
    const response = await request(app.getHttpServer())
      .post('/words')
      .send({ ...validBody, ...fields })
    expect(response.status).toBe(201)
    return response.body
  }

  /** Creates a topic through the API and returns its id. */
  async function createTopic(name: string): Promise<string> {
    const response = await request(app.getHttpServer()).post('/topics').send({ name })
    expect(response.status).toBe(201)
    return response.body.id
  }

  beforeEach(async () => {
    const testApp = await createTestApp()
    app = testApp.app
  })

  afterEach(async () => {
    await app.close()
  })

  describe('GET /words', () => {
    it('answers with an empty list when there are no words', async () => {
      const response = await request(app.getHttpServer()).get('/words')

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
    })

    it('lists the words newest first', async () => {
      await createWord({ term: 'first' })
      await createWord({ term: 'second' })
      await createWord({ term: 'third' })

      const response = await request(app.getHttpServer()).get('/words')

      expect(response.status).toBe(200)
      const terms = response.body.map((word: { term: string }) => word.term)
      expect(terms).toEqual(['third', 'second', 'first'])
    })
  })

  describe('GET /words/:id', () => {
    it('answers with the word', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer()).get(`/words/${word.id}`)

      expect(response.status).toBe(200)
      expect(response.body).toEqual(word)
    })
  })

  describe('POST /words', () => {
    it('creates a word and answers 201 with it', async () => {
      const response = await request(app.getHttpServer()).post('/words').send(validBody)

      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        id: expect.stringMatching(UUID_SHAPE),
        term: 'serendipity',
        meaning: 'a happy accident',
        example: 'Finding this cafe was pure serendipity.',
        ipa: null,
        partOfSpeech: null,
        notes: null,
        focus: null,
        tags: ['noun'],
        topicId: null,
        createdAt: expect.any(String),
      })
      // createdAt is an ISO 8601 timestamp.
      const createdAt = response.body.createdAt as string
      expect(new Date(createdAt).toISOString()).toBe(createdAt)
    })

    it('stores the word, so it can be read back', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer()).get('/words')

      expect(response.body).toEqual([word])
    })

    it('trims the term, the meaning and the example', async () => {
      const word = await createWord({
        term: '  serendipity ',
        meaning: '\ta happy accident\n',
        example: '  What luck.  ',
      })

      expect(word.term).toBe('serendipity')
      expect(word.meaning).toBe('a happy accident')
      expect(word.example).toBe('What luck.')
    })

    it('stores the IPA and the part of speech, trimmed and lower-cased', async () => {
      const word = await createWord({ ipa: '  /ˌser.ənˈdɪp.ə.ti/ ', partOfSpeech: ' Noun ' })

      expect(word.ipa).toBe('/ˌser.ənˈdɪp.ə.ti/')
      expect(word.partOfSpeech).toBe('noun')
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body).toMatchObject({ ipa: '/ˌser.ənˈdɪp.ə.ti/', partOfSpeech: 'noun' })
    })

    it('stores the notes, trimmed at the ends, keeping the line breaks inside', async () => {
      const notes = 'Sounds like "seren-dipity".\nSeen in: The Economist'

      const word = await createWord({ notes: `  ${notes}\n\n` })

      expect(word.notes).toBe(notes)
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body.notes).toBe(notes)
    })

    it.each([
      ['an empty string', ''],
      ['only spaces and line breaks', ' \n  '],
      ['null', null],
    ])('stores no notes when they are %s', async (_description, notes) => {
      const word = await createWord({ notes })

      expect(word.notes).toBeNull()
    })

    it('accepts every part of speech in the list', async () => {
      for (const partOfSpeech of ['phrasal-verb', 'idiom', 'interjection', 'other']) {
        const word = await createWord({ partOfSpeech })
        expect(word.partOfSpeech).toBe(partOfSpeech)
      }
    })

    it.each([
      ['an empty string', ''],
      ['only spaces', '   '],
      ['null', null],
    ])('stores no IPA and no part of speech when they are %s', async (_description, value) => {
      const word = await createWord({ ipa: value, partOfSpeech: value })

      expect(word.ipa).toBeNull()
      expect(word.partOfSpeech).toBeNull()
    })

    it('cleans up tags: trims, drops one leading # and lower-cases', async () => {
      const word = await createWord({ tags: ['  Noun ', '#Phrasal-Verb', ' #b2 '] })

      expect(word.tags).toEqual(['noun', 'phrasal-verb', 'b2'])
    })

    it('removes duplicate tags, keeping the first of each', async () => {
      const word = await createWord({ tags: ['verb', 'noun', '#Verb', ' noun ', 'idiom'] })

      expect(word.tags).toEqual(['verb', 'noun', 'idiom'])
    })

    it('counts tags after removing duplicates', async () => {
      const nineTagsEightDifferent = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', '#T1']

      const word = await createWord({ tags: nineTagsEightDifferent })

      expect(word.tags).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'])
    })

    it.each([
      ['an empty string', ''],
      ['only spaces', '   '],
      ['null', null],
    ])('stores no example (null) when the example is %s', async (_description, example) => {
      const word = await createWord({ example })

      expect(word.example).toBeNull()
    })

    it('stores no example, no tags and no topic when they are left out', async () => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ term: 'serendipity', meaning: 'a happy accident' })

      expect(response.status).toBe(201)
      expect(response.body.example).toBeNull()
      expect(response.body.ipa).toBeNull()
      expect(response.body.partOfSpeech).toBeNull()
      expect(response.body.notes).toBeNull()
      expect(response.body.tags).toEqual([])
      expect(response.body.topicId).toBeNull()
    })

    it('puts the word in a topic', async () => {
      const topicId = await createTopic('Travel')

      const word = await createWord({ topicId })

      expect(word.topicId).toBe(topicId)
      // The topic was stored with the word, not only sent back.
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body.topicId).toBe(topicId)
    })

    it('stores no topic when topicId is null', async () => {
      const word = await createWord({ topicId: null })

      expect(word.topicId).toBeNull()
    })

    it('accepts values that are exactly at the limits', async () => {
      const atTheLimits = {
        term: 'a'.repeat(80),
        meaning: 'b'.repeat(500),
        example: 'c'.repeat(500),
        ipa: 'e'.repeat(80),
        notes: 'n'.repeat(1000),
        tags: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 'd'.repeat(24)],
      }

      const word = await createWord(atTheLimits)

      expect(word).toMatchObject(atTheLimits)
    })

    it('counts an emoji as one character, as the database does', async () => {
      // 80 characters for PostgreSQL, although JavaScript's .length says 160.
      await createWord({ term: '🙂'.repeat(80) })

      // "❤️" is two characters for PostgreSQL (a heart and a colour marker): 81 in all.
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ ...validBody, term: 'a'.repeat(79) + '❤️' })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['Term must be at most 80 characters.'])
    })

    it.each(brokenFields)('answers 400 when %s', async (_description, field, message) => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ ...validBody, ...field })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
      // Nothing was stored.
      const list = await request(app.getHttpServer()).get('/words')
      expect(list.body).toEqual([])
    })

    it.each([
      ['term is left out', { meaning: 'a happy accident' }, 'Term is required.'],
      ['term is null', { term: null, meaning: 'a happy accident' }, 'Term is required.'],
      ['meaning is left out', { term: 'serendipity' }, 'Meaning is required.'],
      ['meaning is null', { term: 'serendipity', meaning: null }, 'Meaning is required.'],
    ])('answers 400 when %s', async (_description, body, message) => {
      const response = await request(app.getHttpServer()).post('/words').send(body)

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
    })

    it('reports every field that is wrong, one message each', async () => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ meaning: '', tags: ['Not OK'] })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([
        'Term is required.',
        'Meaning must not be empty.',
        TAG_SHAPE_MESSAGE,
      ])
    })

    it('answers 400 for a field it does not know', async () => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ ...validBody, nickname: 'lucky' })

      expect(response.status).toBe(400)
      expect(response.body).toEqual({
        statusCode: 400,
        message: ['property nickname should not exist'],
        error: 'Bad Request',
      })
    })

    it('answers 400 when the body is a list instead of an object', async () => {
      const response = await request(app.getHttpServer()).post('/words').send([validBody])

      expect(response.status).toBe(400)
    })
  })

  describe('key words (focus)', () => {
    const phrase = { term: 'meet hygiene standards', meaning: 'đạt tiêu chuẩn vệ sinh' }
    const FOCUS_MESSAGE =
      'Key words must be one to three words of the term, side by side (for example "meet" in "meet hygiene standards").'

    it('stores the key words as the term writes them', async () => {
      const word = await createWord({ ...phrase, focus: '  MEET ' })

      expect(word.focus).toBe('meet')
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body.focus).toBe('meet')
    })

    it.each([
      ['left out', undefined],
      ['null', null],
      ['empty', '  '],
    ])('stores none when they are %s', async (_description, focus) => {
      const word = await createWord({ ...phrase, focus })

      expect(word.focus).toBeNull()
    })

    it.each([
      ['not in the term', 'reach'],
      ['not side by side', 'meet standards'],
      ['part of a word', 'mee'],
    ])('turns away key words that are %s', async (_description, focus) => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ ...phrase, focus })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([FOCUS_MESSAGE])
    })

    it('checks the key words of each word of an import against its own term', async () => {
      const response = await request(app.getHttpServer())
        .post('/words/import')
        .send({
          words: [
            { ...phrase, focus: 'meet' },
            { term: 'a clear career path', meaning: 'lộ trình rõ ràng', focus: 'meet' },
          ],
        })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([`words.1.${FOCUS_MESSAGE}`])
    })

    it('changes the key words, checked against the word’s term', async () => {
      const word = await createWord(phrase)

      const changed = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ focus: 'Hygiene Standards' })
      expect(changed.status).toBe(200)
      expect(changed.body.focus).toBe('hygiene standards')

      const refused = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ focus: 'reach' })
      expect(refused.status).toBe(400)
      expect(refused.body.message).toEqual([FOCUS_MESSAGE])
    })

    it('checks key words sent with a new term against the new term', async () => {
      const word = await createWord(phrase)

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ term: 'reach a goal', focus: 'reach' })

      expect(response.status).toBe(200)
      expect(response.body.focus).toBe('reach')
    })

    it('keeps the key words when the term changes around them, and drops them when it does not', async () => {
      const word = await createWord({ ...phrase, focus: 'meet' })

      const kept = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ term: 'meet safety standards' })
      expect(kept.body.focus).toBe('meet')

      const dropped = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ term: 'reach safety standards' })
      expect(dropped.status).toBe(200)
      expect(dropped.body.focus).toBeNull()
    })

    it('removes the key words when they are sent as null', async () => {
      const word = await createWord({ ...phrase, focus: 'meet' })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ focus: null })

      expect(response.body.focus).toBeNull()
    })
  })

  describe('PATCH /words/:id', () => {
    it('changes only the fields that were sent', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ meaning: 'finding something good without looking for it' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        ...word,
        meaning: 'finding something good without looking for it',
      })
      // The change was stored, not only sent back.
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body).toEqual(response.body)
    })

    it('changes nothing when the body is empty', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer()).patch(`/words/${word.id}`).send({})

      expect(response.status).toBe(200)
      expect(response.body).toEqual(word)
    })

    it('can change every field at once, cleaning the values up as POST does', async () => {
      const word = await createWord()
      const topicId = await createTopic('Travel')

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({
          term: '  ephemeral ',
          meaning: ' lasting a very short time ',
          example: ' Fame is ephemeral. ',
          ipa: ' /əˈfem.ɚ.əl/ ',
          partOfSpeech: 'Adjective',
          notes: ' Opposite: permanent. ',
          tags: ['#Adjective', 'adjective', ' C1 '],
          topicId,
        })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: word.id,
        term: 'ephemeral',
        meaning: 'lasting a very short time',
        example: 'Fame is ephemeral.',
        ipa: '/əˈfem.ɚ.əl/',
        partOfSpeech: 'adjective',
        notes: 'Opposite: permanent.',
        focus: null,
        tags: ['adjective', 'c1'],
        topicId,
        createdAt: word.createdAt,
      })
    })

    it.each([
      ['null', null],
      ['an empty string', ''],
    ])('removes the example when it is sent as %s', async (_description, example) => {
      const word = await createWord()

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ example })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, example: null })
    })

    it('removes the IPA and the part of speech when they are sent as null', async () => {
      const word = await createWord({ ipa: '/ˈlʌk.i/', partOfSpeech: 'adjective' })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ ipa: null, partOfSpeech: null })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, ipa: null, partOfSpeech: null })
    })

    it.each([
      ['null', null],
      ['an empty string', ''],
    ])('removes the notes when they are sent as %s', async (_description, notes) => {
      const word = await createWord({ notes: 'Rhymes with "ducky".' })

      const response = await request(app.getHttpServer()).patch(`/words/${word.id}`).send({ notes })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, notes: null })
    })

    it('keeps the notes when they are not sent', async () => {
      const word = await createWord({ notes: 'Rhymes with "ducky".' })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ meaning: 'fortunate' })

      expect(response.body.notes).toBe('Rhymes with "ducky".')
    })

    it('keeps the IPA and the part of speech when they are not sent', async () => {
      const word = await createWord({ ipa: '/ˈlʌk.i/', partOfSpeech: 'adjective' })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ meaning: 'fortunate' })

      expect(response.body).toMatchObject({ ipa: '/ˈlʌk.i/', partOfSpeech: 'adjective' })
    })

    it('moves the word to another topic', async () => {
      const travel = await createTopic('Travel')
      const food = await createTopic('Food')
      const word = await createWord({ topicId: travel })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ topicId: food })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, topicId: food })
      // The change was stored, not only sent back.
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body).toEqual(response.body)
    })

    it('takes the word out of its topic when topicId is null', async () => {
      const topicId = await createTopic('Travel')
      const word = await createWord({ topicId })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ topicId: null })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, topicId: null })
    })

    it('leaves the word in its topic when topicId is not sent', async () => {
      const topicId = await createTopic('Travel')
      const word = await createWord({ topicId })

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ term: 'changed' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, term: 'changed' })
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body.topicId).toBe(topicId)
    })

    it('removes all tags when an empty list is sent', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ tags: [] })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ ...word, tags: [] })
    })

    it.each([
      ...brokenFields,
      // On POST a null term or meaning is "required"; here the field exists, so it is "not text".
      ['term is null', { term: null }, 'Term must be text.'],
      ['meaning is null', { meaning: null }, 'Meaning must be text.'],
    ])('answers 400 when %s', async (_description, field, message) => {
      const word = await createWord()

      const response = await request(app.getHttpServer()).patch(`/words/${word.id}`).send(field)

      expect(response.status).toBe(400)
      expect(response.body).toEqual({ statusCode: 400, message: [message], error: 'Bad Request' })
      // The word was not changed.
      const stored = await request(app.getHttpServer()).get(`/words/${word.id}`)
      expect(stored.body).toEqual(word)
    })

    it('answers 400 for a field it does not know', async () => {
      const word = await createWord()

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({ id: MISSING_ID })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['property id should not exist'])
    })
  })

  describe('DELETE /words/:id', () => {
    it('deletes the word and answers 204 with no body', async () => {
      const kept = await createWord({ term: 'kept' })
      const deleted = await createWord({ term: 'deleted' })

      const response = await request(app.getHttpServer()).delete(`/words/${deleted.id}`)

      expect(response.status).toBe(204)
      expect(response.text).toBe('')
      const after = await request(app.getHttpServer()).get(`/words/${deleted.id}`)
      expect(after.status).toBe(404)
      const list = await request(app.getHttpServer()).get('/words')
      expect(list.body).toEqual([kept])
    })
  })

  describe.each([
    ['an id no word has', MISSING_ID],
    ['an id that is not a uuid', MALFORMED_ID],
  ])('with %s', (_description, id) => {
    const notFound = { statusCode: 404, message: 'Word not found.', error: 'Not Found' }

    beforeEach(async () => {
      // Another word exists, so "not found" is about this id and not an empty table.
      await createWord()
    })

    it('GET answers 404', async () => {
      const response = await request(app.getHttpServer()).get(`/words/${id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('PATCH answers 404', async () => {
      const response = await request(app.getHttpServer())
        .patch(`/words/${id}`)
        .send({ term: 'changed' })

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
    })

    it('DELETE answers 404 and deletes nothing', async () => {
      const response = await request(app.getHttpServer()).delete(`/words/${id}`)

      expect(response.status).toBe(404)
      expect(response.body).toEqual(notFound)
      const list = await request(app.getHttpServer()).get('/words')
      expect(list.body).toHaveLength(1)
    })
  })
})
