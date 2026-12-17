import type { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { signUp, startApp, type SignedInAgent } from './test-server'
import { testDatabaseUrl } from './test-database'

/**
 * A quiz's answers move each word's FSRS card on and are kept in review_logs, in one
 * transaction that locks the cards. Here the rows are read back from PostgreSQL itself.
 */
describe.skipIf(!testDatabaseUrl)('review flow (PostgreSQL)', () => {
  let app: INestApplication
  let dataSource: DataSource
  let ada: SignedInAgent
  let wordId: string
  let otherWordId: string

  beforeAll(async () => {
    app = await startApp()
    dataSource = app.get(DataSource)
    ada = await signUp(app, 'Ada')
    const word = await ada
      .post('/api/words')
      .send({ term: 'ephemeral', meaning: 'lasting a very short time' })
      .expect(201)
    wordId = word.body.id
    const other = await ada
      .post('/api/words')
      .send({ term: 'eternal', meaning: 'lasting for ever' })
      .expect(201)
    otherWordId = other.body.id
  })

  afterAll(async () => {
    await app?.close()
  })

  it('offers a word never reviewed as new', async () => {
    const due = await ada.get('/api/reviews/due').expect(200)
    expect(due.body).toContainEqual(
      expect.objectContaining({
        word: expect.objectContaining({ id: wordId }),
        review: expect.objectContaining({ state: 'new', reps: 0 }),
      }),
    )
  })

  it('saves a review card and a log for each answer', async () => {
    const response = await ada
      .post('/api/reviews')
      .send({
        answers: [
          { wordId, kind: 'choose-meaning', correct: false, chosenWordId: otherWordId, ms: 4200 },
          { wordId, kind: 'type-term', correct: true },
        ],
      })
      .expect(201)
    expect(response.body).toEqual([{ wordId, due: expect.any(String), state: expect.any(String) }])

    const cards = await dataSource.query<Array<{ reps: number; lapses: number }>>(
      'SELECT "reps", "lapses" FROM "review_cards" WHERE "word_id" = $1',
      [wordId],
    )
    expect(cards).toEqual([{ reps: 2, lapses: expect.any(Number) }])

    const logs = await dataSource.query<
      Array<{ kind: string; correct: boolean; chosen_word_id: string | null; ms: number | null }>
    >(
      'SELECT "kind", "correct", "chosen_word_id", "ms" FROM "review_logs" WHERE "word_id" = $1 ORDER BY "reviewed_at", "correct"',
      [wordId],
    )
    expect(logs).toEqual([
      { kind: 'choose-meaning', correct: false, chosen_word_id: otherWordId, ms: 4200 },
      { kind: 'type-term', correct: true, chosen_word_id: null, ms: null },
    ])
  })

  it('counts the answered word as reviewed today and no longer new', async () => {
    const summary = await ada.get('/api/reviews/summary').expect(200)
    expect(summary.body).toMatchObject({ reviewedToday: 1, newCount: 1 })

    const missed = await ada.get('/api/reviews/missed').expect(200)
    expect(missed.body).toEqual([
      expect.objectContaining({ word: expect.objectContaining({ id: wordId }), misses: 1 }),
    ])
  })

  it('moves the same card on when the word is answered again', async () => {
    await ada
      .post('/api/reviews')
      .send({ answers: [{ wordId, kind: 'choose-meaning', correct: true }] })
      .expect(201)

    const [{ count }] = await dataSource.query<Array<{ count: number }>>(
      'SELECT COUNT(*)::int AS "count" FROM "review_cards" WHERE "word_id" = $1',
      [wordId],
    )
    expect(count).toBe(1)
    const [{ logs }] = await dataSource.query<Array<{ logs: number }>>(
      'SELECT COUNT(*)::int AS "logs" FROM "review_logs" WHERE "word_id" = $1',
      [wordId],
    )
    expect(logs).toBe(3)
  })

  it('saves nothing when one of the answers is about an unknown word', async () => {
    const before = await dataSource.query<Array<{ logs: number }>>(
      'SELECT COUNT(*)::int AS "logs" FROM "review_logs"',
    )
    await ada
      .post('/api/reviews')
      .send({
        answers: [
          { wordId: otherWordId, kind: 'choose-meaning', correct: true },
          { wordId: '00000000-0000-4000-8000-000000000000', kind: 'choose-meaning', correct: true },
        ],
      })
      .expect(404)
    const after = await dataSource.query<Array<{ logs: number }>>(
      'SELECT COUNT(*)::int AS "logs" FROM "review_logs"',
    )
    expect(after).toEqual(before)
  })

  it('deletes the card and logs with the word (ON DELETE CASCADE)', async () => {
    await ada.delete(`/api/words/${wordId}`).expect(204)
    const [{ cards, logs }] = await dataSource.query<Array<{ cards: number; logs: number }>>(
      `SELECT
         (SELECT COUNT(*)::int FROM "review_cards" WHERE "word_id" = $1) AS "cards",
         (SELECT COUNT(*)::int FROM "review_logs" WHERE "word_id" = $1) AS "logs"`,
      [wordId],
    )
    expect({ cards, logs }).toEqual({ cards: 0, logs: 0 })
  })
})
