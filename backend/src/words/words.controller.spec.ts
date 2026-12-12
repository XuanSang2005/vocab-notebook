import { randomUUID } from 'node:crypto'
import { type INestApplication, ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from './word.entity'
import { WordsController } from './words.controller'
import { WordsService } from './words.service'

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * A fake database table kept in memory, so these tests need no running PostgreSQL.
 * It has only the repository methods WordsService calls, and copies PostgreSQL where the
 * difference would hide a bug: rows come back unordered unless an order is asked for, an id
 * that is not a uuid is an error, and a row changes only when it is saved.
 */
class FakeWordsRepository {
  private rows: Word[] = []
  /** Each new row is one second newer than the one before, so "newest first" is unambiguous. */
  private nextCreatedAt = Date.parse('2026-01-01T00:00:00.000Z')

  create(fields: Partial<Word>): Word {
    return Object.assign(new Word(), fields)
  }

  async find(options?: { order?: { createdAt?: 'ASC' | 'DESC' } }): Promise<Word[]> {
    // Rows are stored oldest first; that is the order when the caller asks for none.
    const copies = this.rows.map((row) => this.copy(row))
    if (options?.order?.createdAt === 'DESC') copies.reverse()
    return copies
  }

  async findOneBy(where: { id: string }): Promise<Word | null> {
    if (!UUID_SHAPE.test(where.id)) {
      throw new Error(`invalid input syntax for type uuid: "${where.id}"`)
    }
    const row = this.rows.find((candidate) => candidate.id === where.id)
    return row ? this.copy(row) : null
  }

  async save(word: Word): Promise<Word> {
    if (word.id === undefined) {
      // A new row: the database makes up the id and the creation time.
      word.id = randomUUID()
      word.createdAt = new Date(this.nextCreatedAt)
      this.nextCreatedAt += 1000
      this.rows.push(this.copy(word))
    } else {
      this.rows = this.rows.map((row) => (row.id === word.id ? this.copy(word) : row))
    }
    return word
  }

  async remove(word: Word): Promise<Word> {
    this.rows = this.rows.filter((row) => row.id !== word.id)
    return word
  }

  private copy(word: Word): Word {
    return Object.assign(new Word(), word, { tags: [...word.tags] })
  }
}

/** A well-formed id that no word has. */
const MISSING_ID = '3f2b8c1e-9d4a-4e6f-8a1b-5c7d9e0f1a2b'
const MALFORMED_ID = 'not-a-uuid'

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

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [WordsController],
      providers: [
        WordsService,
        { provide: getRepositoryToken(Word), useValue: new FakeWordsRepository() },
      ],
    }).compile()

    app = moduleRef.createNestApplication()
    // The same options as the real app (main.ts).
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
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
        tags: ['noun'],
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

    it('stores no example and no tags when both are left out', async () => {
      const response = await request(app.getHttpServer())
        .post('/words')
        .send({ term: 'serendipity', meaning: 'a happy accident' })

      expect(response.status).toBe(201)
      expect(response.body.example).toBeNull()
      expect(response.body.tags).toEqual([])
    })

    it('accepts values that are exactly at the limits', async () => {
      const atTheLimits = {
        term: 'a'.repeat(80),
        meaning: 'b'.repeat(500),
        example: 'c'.repeat(500),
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

      const response = await request(app.getHttpServer())
        .patch(`/words/${word.id}`)
        .send({
          term: '  ephemeral ',
          meaning: ' lasting a very short time ',
          example: ' Fame is ephemeral. ',
          tags: ['#Adjective', 'adjective', ' C1 '],
        })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: word.id,
        term: 'ephemeral',
        meaning: 'lasting a very short time',
        example: 'Fame is ephemeral.',
        tags: ['adjective', 'c1'],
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
