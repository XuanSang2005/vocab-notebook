import { ConfigService } from '@nestjs/config'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { AuthController } from '../auth/auth.controller'
import { AuthService } from '../auth/auth.service'
import { OAuthClient } from '../auth/oauth-client'
import { User } from '../auth/user.entity'
import { FakeDatabase } from '../testing/fake-database'
import { applyHttpSecurity, parseTrustProxy } from './http-security'

/** backend/.env with Google set up and no APP_URL, so the app goes by the request's address. */
const BASE_ENV: Record<string, string> = {
  SESSION_SECRET: 'a-secret-only-the-server-knows',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
}

describe('applyHttpSecurity', () => {
  let app: NestExpressApplication

  const server = () => app.getHttpServer()

  async function start(env: Record<string, string> = {}) {
    const settings = { ...BASE_ENV, ...env }
    const config = { get: (name: string) => settings[name] }
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: ConfigService, useValue: config },
        { provide: getRepositoryToken(User), useValue: new FakeDatabase().users },
        { provide: OAuthClient, useValue: { fetchProfile: vi.fn() } },
      ],
    }).compile()
    app = moduleRef.createNestApplication<NestExpressApplication>()
    applyHttpSecurity(app, config)
    await app.init()
  }

  afterEach(async () => {
    await app.close()
  })

  /** What the browser sees after a reverse proxy took an HTTPS request for vocab.example. */
  const throughProxy = (path: string) =>
    request(server())
      .get(path)
      .set('Host', 'vocab.example')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Forwarded-For', '203.0.113.7')

  describe('security headers', () => {
    it('allows a JSON answer nothing: no scripts, no loading, no framing', async () => {
      await start()

      const response = await request(server()).get('/auth/session')

      expect(response.status).toBe(200)
      expect(response.headers['content-security-policy']).toBe(
        "default-src 'none';frame-ancestors 'none'",
      )
      expect(response.headers['x-content-type-options']).toBe('nosniff')
      expect(response.headers['x-frame-options']).toBe('DENY')
      expect(response.headers['strict-transport-security']).toBe('max-age=15552000')
      expect(response.headers['referrer-policy']).toBe('no-referrer')
      expect(response.headers['x-powered-by']).toBeUndefined()
    })

    it('still sends the browser to Google, with the headers on the redirect', async () => {
      await start()

      const response = await request(server()).get('/auth/google')

      expect(response.status).toBe(302)
      expect(response.headers.location).toMatch(/^https:\/\/accounts\.google\.com\//)
      expect(response.headers['content-security-policy']).toBe(
        "default-src 'none';frame-ancestors 'none'",
      )
    })

    it('still sends the browser back to the sign-in page from the callback', async () => {
      await start()

      const response = await request(server()).get('/auth/google/callback?error=access_denied')

      expect(response.status).toBe(302)
      expect(new URL(response.headers.location).pathname).toBe('/login')
    })
  })

  describe('TRUST_PROXY', () => {
    it('ignores the X-Forwarded-* headers by default, since anyone could send them', async () => {
      await start()

      const response = await throughProxy('/auth/google')

      const target = new URL(response.headers.location)
      expect(target.searchParams.get('redirect_uri')).toBe(
        'http://vocab.example/api/auth/google/callback',
      )
      expect(response.headers['set-cookie']?.[0]).not.toContain('Secure')
    })

    it('when set, knows the app is served over HTTPS and makes Secure cookies', async () => {
      await start({ TRUST_PROXY: '1' })

      const response = await throughProxy('/auth/google')

      const target = new URL(response.headers.location)
      expect(target.searchParams.get('redirect_uri')).toBe(
        'https://vocab.example/api/auth/google/callback',
      )
      expect(response.headers['set-cookie']?.[0]).toContain('Secure')
    })
  })
})

describe('parseTrustProxy', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['  ', false],
    ['false', false],
    ['0', false],
    ['true', true],
    ['1', 1],
    [' 2 ', 2],
    ['loopback', 'loopback'],
    ['10.0.0.0/8, 127.0.0.1', '10.0.0.0/8, 127.0.0.1'],
  ])('reads %j as %j', (value, expected) => {
    expect(parseTrustProxy(value)).toBe(expected)
  })
})
