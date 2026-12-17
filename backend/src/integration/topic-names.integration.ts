import type { INestApplication } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { signUp, startApp, type SignedInAgent } from './test-server'
import { testDatabaseUrl } from './test-database'

/** PostgreSQL's code for a unique index refusing a row. */
const UNIQUE_VIOLATION = '23505'

/**
 * One user cannot have two topics with the same name, ignoring case. The service checks first,
 * but the unique index on (user_id, lower(name)) from the migrations has the last word.
 */
describe.skipIf(!testDatabaseUrl)('topic names (PostgreSQL)', () => {
  let app: INestApplication
  let ada: SignedInAgent
  let bob: SignedInAgent

  beforeAll(async () => {
    app = await startApp()
    ada = await signUp(app, 'Ada')
    bob = await signUp(app, 'Bob')
  })

  afterAll(async () => {
    await app?.close()
  })

  it('refuses a name one of the user’s topics has, in any case', async () => {
    await ada.post('/api/topics').send({ name: 'Travel' }).expect(201)
    await ada.post('/api/topics').send({ name: 'TRAVEL' }).expect(409)
    await ada.post('/api/topics').send({ name: 'travel' }).expect(409)
  })

  it('lets another user have a topic of the same name', async () => {
    await bob.post('/api/topics').send({ name: 'travel' }).expect(201)
  })

  it('lets a topic be renamed to another case of its own name', async () => {
    const topic = await ada.post('/api/topics').send({ name: 'food' }).expect(201)
    await ada.patch(`/api/topics/${topic.body.id}`).send({ name: 'Food' }).expect(200)
  })

  it('answers 409 to the second of two requests for the same name at the same moment', async () => {
    // Both may pass the service's check before either row is saved; then the index decides.
    const statuses = await Promise.all(
      ['Weather', 'WEATHER'].map(async (name) => {
        const response = await ada.post('/api/topics').send({ name })
        return response.status
      }),
    )
    expect(statuses.sort()).toEqual([201, 409])
  })

  it('has the unique index itself refuse a second name, whatever its case', async () => {
    const dataSource = app.get(DataSource)
    const [{ id: userId }] = await dataSource.query<Array<{ id: string }>>(
      `INSERT INTO "users" ("provider", "provider_id", "name") VALUES ('google', 'index-test', 'Cy') RETURNING "id"`,
    )
    const insert = (name: string) =>
      dataSource.query(`INSERT INTO "topics" ("user_id", "name", "color") VALUES ($1, $2, 'sky')`, [
        userId,
        name,
      ])

    await insert('Music')
    await expect(insert('mUSIC')).rejects.toMatchObject({
      driverError: { code: UNIQUE_VIOLATION },
    })
  })
})
