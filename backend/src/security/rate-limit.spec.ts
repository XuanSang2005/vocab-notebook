import { Controller, Get, Global, Module, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { AuthController } from '../auth/auth.controller'
import { AuthService } from '../auth/auth.service'
import { OAuthClient } from '../auth/oauth-client'
import { Public } from '../auth/session.decorators'
import { User } from '../auth/user.entity'
import { FakeDatabase } from '../testing/fake-database'
import { validationPipeOptions } from '../validation/validation.options'
import { applyHttpSecurity } from './http-security'
import {
  DEFAULT_REQUESTS_PER_MINUTE,
  DEFAULT_SIGN_IN_TRIES_PER_MINUTE,
  RateLimitModule,
  rateLimitOptions,
} from './rate-limit'

/** Two plain routes, to see that the sign-in limit leaves them alone. */
@Public()
@Controller('probe')
class ProbeController {
  @Get('one')
  one(): { ok: true } {
    return { ok: true }
  }

  @Get('two')
  two(): { ok: true } {
    return { ok: true }
  }
}

/** backend/.env for these tests: small limits, so a spec needs only a few requests. */
const ENV: Record<string, string> = {
  SESSION_SECRET: 'a-secret-only-the-server-knows',
  RATE_LIMIT_PER_MINUTE: '6',
  SIGN_IN_TRIES_PER_MINUTE: '3',
  TRUST_PROXY: '1',
}

const config = { get: (name: string) => ENV[name] }

/** ConfigService for every module, the rate limit's included, as in the real app. */
@Global()
@Module({
  providers: [{ provide: ConfigService, useValue: config }],
  exports: [ConfigService],
})
class FakeConfigModule {}

const WRONG = { email: 'ada@example.com', password: 'not the password' }
const ADA = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'correct horse' }

describe('rate limits', () => {
  let app: NestExpressApplication

  const server = () => app.getHttpServer()

  beforeEach(async () => {
    const database = new FakeDatabase()
    const moduleRef = await Test.createTestingModule({
      imports: [FakeConfigModule, RateLimitModule],
      controllers: [AuthController, ProbeController],
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: database.users },
        { provide: OAuthClient, useValue: { fetchProfile: vi.fn() } },
      ],
    }).compile()

    app = moduleRef.createNestApplication<NestExpressApplication>()
    // As in main.ts: TRUST_PROXY decides which address a request counts against.
    applyHttpSecurity(app, config)
    app.useGlobalPipes(new ValidationPipe(validationPipeOptions))
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  /** Tries a wrong password from `address` (as the proxy reports it). */
  const tryPassword = (address = '203.0.113.7') =>
    request(server()).post('/auth/sign-in').set('X-Forwarded-For', address).send(WRONG)

  describe('signing in', () => {
    it('answers 429 once one address has used up its tries', async () => {
      for (let i = 0; i < 3; i++) expect((await tryPassword()).status).toBe(401)

      const response = await tryPassword()

      expect(response.status).toBe(429)
      expect(response.body).toEqual({
        statusCode: 429,
        message: 'Too many sign-in tries. Please wait a minute and try again.',
      })
      expect(response.headers['retry-after']).toBe('60')
    })

    it('counts signing up and signing in together', async () => {
      await tryPassword()
      await tryPassword()
      const signUp = () =>
        request(server()).post('/auth/sign-up').set('X-Forwarded-For', '203.0.113.7').send(ADA)
      expect((await signUp()).status).toBe(201)

      const response = await signUp()

      expect(response.status).toBe(429)
      expect(response.body.message).toBe(
        'Too many sign-in tries. Please wait a minute and try again.',
      )
    })

    it('counts a right password as a try too', async () => {
      await request(server()).post('/auth/sign-up').set('X-Forwarded-For', '198.51.100.1').send(ADA)
      for (let i = 0; i < 2; i++) await tryPassword()

      const response = await request(server())
        .post('/auth/sign-in')
        .set('X-Forwarded-For', '203.0.113.7')
        .send({ email: ADA.email, password: ADA.password })

      expect(response.status).toBe(200)
      expect((await tryPassword()).status).toBe(429)
    })

    it('leaves other addresses alone', async () => {
      for (let i = 0; i < 4; i++) await tryPassword('203.0.113.7')

      expect((await tryPassword('198.51.100.1')).status).toBe(401)
    })

    it('leaves the other routes alone', async () => {
      for (let i = 0; i < 4; i++) await tryPassword()

      const from = (path: string) =>
        request(server()).get(path).set('X-Forwarded-For', '203.0.113.7')
      expect((await from('/auth/session')).status).toBe(200)
      expect((await from('/probe/one')).status).toBe(200)
      // The Google sign-in is not a password try (it is not set up here, so it goes back).
      expect((await from('/auth/google')).status).toBe(302)
    })
  })

  describe('every other route', () => {
    it('answers 429 only after many requests to the same route', async () => {
      for (let i = 0; i < 6; i++)
        expect((await request(server()).get('/probe/one')).status).toBe(200)

      const response = await request(server()).get('/probe/one')

      expect(response.status).toBe(429)
      expect(response.body.message).toBe('Too many requests. Please wait a minute and try again.')
      expect(response.headers['retry-after']).toBe('60')
      expect((await request(server()).get('/probe/two')).status).toBe(200)
    })

    it('sends no rate-limit headers with an ordinary answer', async () => {
      const response = await request(server()).get('/probe/one')

      expect(Object.keys(response.headers).filter((name) => name.includes('ratelimit'))).toEqual([])
    })
  })
})

describe('rateLimitOptions', () => {
  const limits = (env: Record<string, string>) => {
    const options = rateLimitOptions({ get: (name: string) => env[name] })
    if (Array.isArray(options)) throw new Error('Expected the object form.')
    return Object.fromEntries(options.throttlers.map((t) => [t.name, t.limit]))
  }

  it('uses the defaults when .env says nothing', () => {
    expect(limits({})).toEqual({
      default: DEFAULT_REQUESTS_PER_MINUTE,
      'sign-in': DEFAULT_SIGN_IN_TRIES_PER_MINUTE,
    })
    expect(limits({ RATE_LIMIT_PER_MINUTE: ' ', SIGN_IN_TRIES_PER_MINUTE: '' })).toEqual({
      default: 300,
      'sign-in': 10,
    })
  })

  it('takes the limits from .env', () => {
    expect(limits({ RATE_LIMIT_PER_MINUTE: '1000', SIGN_IN_TRIES_PER_MINUTE: '5' })).toEqual({
      default: 1000,
      'sign-in': 5,
    })
  })

  it.each(['0', '-3', '2.5', 'ten'])('refuses to start with a limit of "%s"', (value) => {
    expect(() => limits({ SIGN_IN_TRIES_PER_MINUTE: value })).toThrow(
      `SIGN_IN_TRIES_PER_MINUTE must be a whole number above 0, not "${value}".`,
    )
  })
})
