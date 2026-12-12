import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { HealthController } from './health.controller'

describe('GET /health', () => {
  let app: INestApplication
  const query = vi.fn()

  beforeEach(async () => {
    query.mockReset()
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      // A fake database, so this test needs no running PostgreSQL.
      providers: [{ provide: DataSource, useValue: { query } }],
    }).compile()

    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  it('reports ok when the database answers', async () => {
    query.mockResolvedValue([{ '?column?': 1 }])

    const response = await request(app.getHttpServer()).get('/health')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', database: 'up' })
  })

  it('reports 503 when the database is unreachable', async () => {
    query.mockRejectedValue(new Error('connection refused'))

    const response = await request(app.getHttpServer()).get('/health')

    expect(response.status).toBe(503)
    expect(response.body).toEqual({ status: 'error', database: 'down' })
  })
})
