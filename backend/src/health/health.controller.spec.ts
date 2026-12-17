import { type INestApplication, Logger, ServiceUnavailableException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { DataSource } from 'typeorm'
import { HEALTH_DATABASE_TIMEOUT_MS, HealthController } from './health.controller'

describe('GET /health', () => {
  let app: INestApplication
  const query = vi.fn()

  beforeEach(async () => {
    query.mockReset()
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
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
    vi.useRealTimers()
    vi.restoreAllMocks()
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

  it('reports 503 when the database does not answer in time', async () => {
    vi.useFakeTimers()
    query.mockReturnValue(new Promise(() => {}))

    const answer = app.get(HealthController).check()
    const failed = expect(answer).rejects.toThrow(ServiceUnavailableException)
    await vi.advanceTimersByTimeAsync(HEALTH_DATABASE_TIMEOUT_MS)
    await failed
  })
})
