import { Controller, Get, Logger as NestLogger, type INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Logger, LoggerModule } from 'nestjs-pino'
import request from 'supertest'
import { buildLoggerParams, logLevel } from './logging.options'

/** A route that logs the way the app's services do: with `new Logger(...)` from Nest. */
@Controller('probe')
class ProbeController {
  private readonly logger = new NestLogger('Probe')

  @Get()
  probe() {
    this.logger.log('handling the probe')
    return { ok: true }
  }
}

describe('logging', () => {
  let app: INestApplication
  let lines: Array<Record<string, unknown>>

  beforeEach(async () => {
    lines = []
    // JSON lines (production), written to `lines` instead of stdout so the spec can read them.
    const params = buildLoggerParams({ NODE_ENV: 'production', LOG_LEVEL: 'info' })
    const destination = { write: (line: string) => lines.push(JSON.parse(line)) }
    const moduleRef = await Test.createTestingModule({
      imports: [LoggerModule.forRoot({ pinoHttp: [params.pinoHttp as object, destination] })],
      controllers: [ProbeController],
    }).compile()

    app = moduleRef.createNestApplication({ bufferLogs: true })
    app.useLogger(app.get(Logger))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  const probeLine = () => lines.find((line) => line.msg === 'handling the probe')
  const requestLine = () => lines.find((line) => line.msg === 'request completed')

  it('gives each request a new id, sent back and on every line logged for it', async () => {
    const response = await request(app.getHttpServer()).get('/probe')

    const id = response.headers['x-request-id']
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(probeLine()).toMatchObject({ reqId: id, context: 'Probe', level: 30 })
    expect(requestLine()).toMatchObject({ reqId: id, res: { statusCode: 200 } })
  })

  it('keeps the id a proxy sent, unless it does not look like one', async () => {
    const kept = await request(app.getHttpServer()).get('/probe').set('X-Request-Id', 'edge-42')
    expect(kept.headers['x-request-id']).toBe('edge-42')
    expect(probeLine()).toMatchObject({ reqId: 'edge-42' })

    const replaced = await request(app.getHttpServer())
      .get('/probe')
      .set('X-Request-Id', 'two words')
    expect(replaced.headers['x-request-id']).not.toBe('two words')
    expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('never writes the session cookie or an authorization header', async () => {
    await request(app.getHttpServer())
      .get('/probe')
      .set('Cookie', 'session=very-secret')
      .set('Authorization', 'Bearer also-secret')

    const { headers } = requestLine()!.req as { headers: Record<string, string> }
    expect(headers.cookie).toBe('[Redacted]')
    expect(headers.authorization).toBe('[Redacted]')
    expect(JSON.stringify(lines)).not.toContain('secret')
  })

  it('never writes a password logged with a line', () => {
    const logger = app.get(Logger)
    logger.log({ body: { email: 'ada@example.com', password: 'hunter2' } }, 'signing in')

    expect(JSON.stringify(lines)).not.toContain('hunter2')
  })

  it('logs at the level from LOG_LEVEL, and at info when it is unset or unknown', () => {
    expect(logLevel({ LOG_LEVEL: 'debug' })).toBe('debug')
    expect(logLevel({ LOG_LEVEL: ' WARN ' })).toBe('warn')
    expect(logLevel({})).toBe('info')
    expect(logLevel({ LOG_LEVEL: 'loud' })).toBe('info')
  })

  it('writes readable lines outside production, and JSON in production', () => {
    const development = buildLoggerParams({}).pinoHttp as { transport?: { target: string } }
    const production = buildLoggerParams({ NODE_ENV: 'production' }).pinoHttp as {
      transport?: unknown
    }
    expect(development.transport?.target).toBe('pino-pretty')
    expect(production.transport).toBeUndefined()
  })
})
