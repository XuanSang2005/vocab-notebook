import { Controller, Get, type INestApplication, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import request from 'supertest'
import { FakeDatabase, UUID_SHAPE } from '../testing/fake-database'
import { Topic } from '../topics/topic.entity'
import { validationPipeOptions } from '../validation/validation.options'
import { Word } from '../words/word.entity'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { OAuthClient, type ProviderProfile } from './oauth-client'
import { CurrentUser, Public } from './session.decorators'
import { SessionGuard } from './session.guard'
import { createSessionToken } from './session-token'
import { User } from './user.entity'

/** Two routes to try the session guard on: one for signed-in people, one for anyone. */
@Controller('probe')
class ProbeController {
  @Get()
  whoAmI(@CurrentUser() user: User): { id: string } {
    return { id: user.id }
  }

  @Public()
  @Get('open')
  open(): { open: true } {
    return { open: true }
  }
}

/** A word or topic from before there were accounts: it belongs to nobody. */
function ownerlessWord(term: string): Word {
  return Object.assign(new Word(), {
    id: crypto.randomUUID(),
    term,
    meaning: 'something',
    example: null,
    ipa: null,
    partOfSpeech: null,
    tags: [],
    topicId: null,
    userId: null,
    createdAt: new Date(),
  })
}

function ownerlessTopic(name: string): Topic {
  return Object.assign(new Topic(), {
    id: crypto.randomUUID(),
    name,
    color: 'sky',
    description: null,
    sharedBy: null,
    publishedAt: null,
    userId: null,
    createdAt: new Date(),
  })
}

/** The address the app is served at in these tests. */
const APP = 'https://vocab.example'

/** backend/.env with everything set. */
const FULL_ENV: Record<string, string> = {
  APP_URL: `${APP}/`,
  SESSION_SECRET: 'a-secret-only-the-server-knows',
  GOOGLE_CLIENT_ID: 'google-id',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  FACEBOOK_APP_ID: 'facebook-id',
  FACEBOOK_APP_SECRET: 'facebook-secret',
}

const SANG: ProviderProfile = {
  id: '1234567890',
  name: 'Sang Truong',
  email: 'sang@example.com',
  avatarUrl: 'https://pictures.example/sang.jpg',
}

/** What the fake provider answers when a code is traded in. */
const fetchProfile = vi.fn()

/** The `name=value` of one cookie among the Set-Cookie headers of a response. */
function cookieOf(response: request.Response, name: string): string | undefined {
  const headers = response.headers['set-cookie'] as unknown as string[] | undefined
  return headers?.find((header) => header.startsWith(`${name}=`))?.split(';')[0]
}

/** The full Set-Cookie header of one cookie, with its attributes. */
function cookieHeader(response: request.Response, name: string): string {
  const headers = response.headers['set-cookie'] as unknown as string[]
  return headers.find((header) => header.startsWith(`${name}=`)) ?? ''
}

describe('auth API', () => {
  let app: INestApplication
  let database: FakeDatabase
  let env: Record<string, string>

  const server = () => app.getHttpServer()

  /** Goes to the provider and comes back with a code, like a person who signs in there. */
  async function signIn(provider: 'google' | 'facebook', code = 'the-code') {
    const start = await request(server()).get(`/auth/${provider}`)
    const state = new URL(start.headers.location).searchParams.get('state')!
    return request(server())
      .get(`/auth/${provider}/callback`)
      .query({ code, state })
      .set('Cookie', cookieOf(start, 'vn_oauth_state')!)
  }

  beforeEach(async () => {
    fetchProfile.mockReset()
    fetchProfile.mockResolvedValue(SANG)
    env = { ...FULL_ENV }
    database = new FakeDatabase()
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, ProbeController],
      providers: [
        AuthService,
        // The guard of the real app (auth.module.ts): every route here must be open to all.
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: getRepositoryToken(User), useValue: database.users },
        // backend/.env, as an object the tests can change.
        { provide: ConfigService, useValue: { get: (name: string) => env[name] } },
        // A fake provider, so these tests never call Google or Facebook.
        { provide: OAuthClient, useValue: { fetchProfile } },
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

  describe('GET /auth/:provider', () => {
    it('sends the browser to Google, asking for the name, email and picture', async () => {
      const response = await request(server()).get('/auth/google')

      expect(response.status).toBe(302)
      const target = new URL(response.headers.location)
      expect(`${target.origin}${target.pathname}`).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth',
      )
      expect(Object.fromEntries(target.searchParams)).toEqual({
        client_id: 'google-id',
        redirect_uri: `${APP}/api/auth/google/callback`,
        response_type: 'code',
        scope: 'openid email profile',
        state: expect.stringMatching(/^[0-9a-f]{64}$/),
      })
    })

    it('sends the browser to Facebook', async () => {
      const response = await request(server()).get('/auth/facebook')

      expect(response.status).toBe(302)
      const target = new URL(response.headers.location)
      expect(`${target.origin}${target.pathname}`).toBe('https://www.facebook.com/dialog/oauth')
      expect(Object.fromEntries(target.searchParams)).toMatchObject({
        client_id: 'facebook-id',
        redirect_uri: `${APP}/api/auth/facebook/callback`,
        response_type: 'code',
        scope: 'email,public_profile',
      })
    })

    it('remembers the state in a cookie scripts cannot read, different every time', async () => {
      const first = await request(server()).get('/auth/google')
      const second = await request(server()).get('/auth/google')

      const state = new URL(first.headers.location).searchParams.get('state')
      expect(cookieOf(first, 'vn_oauth_state')).toBe(`vn_oauth_state=${state}`)
      const header = cookieHeader(first, 'vn_oauth_state')
      expect(header).toContain('HttpOnly')
      expect(header).toContain('SameSite=Lax')
      expect(header).toContain('Path=/api/auth')
      // The app is served over https here.
      expect(header).toContain('Secure')
      expect(cookieOf(second, 'vn_oauth_state')).not.toBe(cookieOf(first, 'vn_oauth_state'))
    })

    it('never puts the client secret in the address', async () => {
      const response = await request(server()).get('/auth/google')
      expect(response.headers.location).not.toContain('google-secret')
    })

    it.each([
      ['the client id is missing', 'GOOGLE_CLIENT_ID'],
      ['the client secret is missing', 'GOOGLE_CLIENT_SECRET'],
      ['there is no session secret', 'SESSION_SECRET'],
    ])('sends the browser back to the sign-in page when %s', async (_description, name) => {
      env[name] = '  '

      const response = await request(server()).get('/auth/google')

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${APP}/login?error=not-set-up&provider=google`)
      expect(cookieOf(response, 'vn_oauth_state')).toBeUndefined()
    })

    it('uses the host of the request when APP_URL is not set', async () => {
      delete env.APP_URL

      const response = await request(server()).get('/auth/google').set('Host', 'localhost:5173')

      const target = new URL(response.headers.location)
      expect(target.searchParams.get('redirect_uri')).toBe(
        'http://localhost:5173/api/auth/google/callback',
      )
      // Plain http in development: the cookie must not be marked Secure, or it is never sent.
      expect(cookieHeader(response, 'vn_oauth_state')).not.toContain('Secure')
    })

    it('answers 404 for a provider it does not know', async () => {
      const response = await request(server()).get('/auth/twitter')
      expect(response.status).toBe(404)
    })
  })

  describe('GET /auth/:provider/callback', () => {
    it('signs a new person in: makes a user, sets the session cookie, opens the notebook', async () => {
      const response = await signIn('google')

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${APP}/app`)
      expect(fetchProfile).toHaveBeenCalledWith(
        'google',
        { clientId: 'google-id', clientSecret: 'google-secret' },
        'the-code',
        `${APP}/api/auth/google/callback`,
      )
      expect(database.userRows).toHaveLength(1)
      expect(database.userRows[0]).toMatchObject({
        id: expect.stringMatching(UUID_SHAPE),
        provider: 'google',
        providerId: '1234567890',
        name: 'Sang Truong',
        email: 'sang@example.com',
        avatarUrl: 'https://pictures.example/sang.jpg',
      })

      const header = cookieHeader(response, 'vn_session')
      expect(header).toContain('HttpOnly')
      expect(header).toContain('SameSite=Lax')
      expect(header).toContain('Path=/')
      expect(header).toContain('Secure')
      // 30 days.
      expect(header).toContain('Max-Age=2592000')
      // The state is used up.
      expect(cookieOf(response, 'vn_oauth_state')).toBe('vn_oauth_state=')
    })

    it('recognises a person who comes back, and takes over their new name and picture', async () => {
      await signIn('google')
      fetchProfile.mockResolvedValue({ ...SANG, name: 'Sang T.', avatarUrl: null })

      const response = await signIn('google')

      expect(response.headers.location).toBe(`${APP}/app`)
      expect(database.userRows).toHaveLength(1)
      expect(database.userRows[0]).toMatchObject({ name: 'Sang T.', avatarUrl: null })
    })

    it('keeps Google and Facebook accounts apart, even with the same id and email', async () => {
      await signIn('google')
      await signIn('facebook')

      expect(database.userRows.map((user) => user.provider)).toEqual(['google', 'facebook'])
    })

    it('accepts a Facebook account without an email', async () => {
      fetchProfile.mockResolvedValue({ ...SANG, email: null })

      const response = await signIn('facebook')

      expect(response.headers.location).toBe(`${APP}/app`)
      expect(database.userRows[0]).toMatchObject({ provider: 'facebook', email: null })
    })

    it('cuts a name that is too long, and calls a nameless person "Learner"', async () => {
      fetchProfile.mockResolvedValue({ ...SANG, name: 'n'.repeat(200) })
      await signIn('google')
      fetchProfile.mockResolvedValue({ ...SANG, id: 'another', name: '   ' })
      await signIn('google')

      expect(database.userRows.map((user) => user.name)).toEqual(['n'.repeat(120), 'Learner'])
    })

    it('says "cancelled" when the person pressed Cancel at the provider', async () => {
      const start = await request(server()).get('/auth/facebook')

      const response = await request(server())
        .get('/auth/facebook/callback')
        .query({ error: 'access_denied', state: 'whatever' })
        .set('Cookie', cookieOf(start, 'vn_oauth_state')!)

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${APP}/login?error=cancelled&provider=facebook`)
      expect(fetchProfile).not.toHaveBeenCalled()
      expect(cookieOf(response, 'vn_session')).toBeUndefined()
    })

    it.each([
      ['the state is not the one this browser was sent off with', { state: 'f'.repeat(64) }, true],
      ['there is no state', {}, true],
      ['the browser has no state cookie', { state: 'f'.repeat(64) }, false],
    ])('refuses when %s', async (_description, query, sendCookie) => {
      const start = await request(server()).get('/auth/google')
      const call = request(server())
        .get('/auth/google/callback')
        .query({ code: 'the-code', ...query })
      if (sendCookie) call.set('Cookie', cookieOf(start, 'vn_oauth_state')!)

      const response = await call

      expect(response.headers.location).toBe(`${APP}/login?error=failed&provider=google`)
      expect(fetchProfile).not.toHaveBeenCalled()
      expect(database.userRows).toEqual([])
      expect(cookieOf(response, 'vn_session')).toBeUndefined()
    })

    it('refuses when there is no code', async () => {
      const start = await request(server()).get('/auth/google')
      const state = new URL(start.headers.location).searchParams.get('state')!

      const response = await request(server())
        .get('/auth/google/callback')
        .query({ state })
        .set('Cookie', cookieOf(start, 'vn_oauth_state')!)

      expect(response.headers.location).toBe(`${APP}/login?error=failed&provider=google`)
      expect(fetchProfile).not.toHaveBeenCalled()
    })

    it.each([
      ['the provider refuses the code', () => fetchProfile.mockRejectedValue(new Error('400'))],
      ['the provider sends no id', () => fetchProfile.mockResolvedValue({ ...SANG, id: '' })],
    ])('says "failed" and signs nobody in when %s', async (_description, arrange) => {
      arrange()

      const response = await signIn('google')

      expect(response.status).toBe(302)
      expect(response.headers.location).toBe(`${APP}/login?error=failed&provider=google`)
      expect(database.userRows).toEqual([])
      expect(cookieOf(response, 'vn_session')).toBeUndefined()
    })

    it('answers 404 for a provider it does not know', async () => {
      const response = await request(server()).get('/auth/twitter/callback').query({ code: 'x' })
      expect(response.status).toBe(404)
    })
  })

  describe('GET /auth/session', () => {
    it('says nobody is signed in without a cookie', async () => {
      const response = await request(server()).get('/auth/session')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ user: null })
    })

    it('says who is signed in, without the id the provider gave them', async () => {
      const signedIn = await signIn('google')

      const response = await request(server())
        .get('/auth/session')
        .set('Cookie', cookieOf(signedIn, 'vn_session')!)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        user: {
          id: database.userRows[0].id,
          name: 'Sang Truong',
          email: 'sang@example.com',
          avatarUrl: 'https://pictures.example/sang.jpg',
          provider: 'google',
        },
      })
    })

    it('does not accept a cookie that was changed', async () => {
      const signedIn = await signIn('google')
      await signIn('facebook')
      const [mine, expiry, signature] = cookieOf(signedIn, 'vn_session')!
        .slice('vn_session='.length)
        .split('.')
      const other = database.userRows[1].id
      expect(mine).toBe(database.userRows[0].id)

      // Someone else's id, or a later expiry, under the old signature.
      for (const forged of [`${other}.${expiry}.${signature}`, `${mine}.${expiry}9.${signature}`]) {
        const response = await request(server())
          .get('/auth/session')
          .set('Cookie', `vn_session=${forged}`)
        expect(response.body).toEqual({ user: null })
      }
    })

    it.each([
      ['signed with another secret', () => createSessionToken('u', Date.now() + 60_000, 'guess')],
      ['that is not a token at all', () => 'nonsense'],
    ])('does not accept a cookie %s', async (_description, token) => {
      const response = await request(server())
        .get('/auth/session')
        .set('Cookie', `vn_session=${token()}`)

      expect(response.body).toEqual({ user: null })
    })

    it('does not accept a cookie that has expired', async () => {
      await signIn('google')
      const expired = createSessionToken(
        database.userRows[0].id,
        Date.now() - 1,
        FULL_ENV.SESSION_SECRET,
      )

      const response = await request(server())
        .get('/auth/session')
        .set('Cookie', `vn_session=${expired}`)

      expect(response.body).toEqual({ user: null })
    })

    it('says nobody is signed in when the user is gone', async () => {
      const signedIn = await signIn('google')
      database.userRows = []

      const response = await request(server())
        .get('/auth/session')
        .set('Cookie', cookieOf(signedIn, 'vn_session')!)

      expect(response.body).toEqual({ user: null })
    })
  })

  describe('POST /auth/sign-out', () => {
    it('answers 204 and clears the session cookie', async () => {
      const signedIn = await signIn('google')

      const response = await request(server())
        .post('/auth/sign-out')
        .set('Cookie', cookieOf(signedIn, 'vn_session')!)

      expect(response.status).toBe(204)
      expect(response.text).toBe('')
      const header = cookieHeader(response, 'vn_session')
      expect(header).toMatch(/^vn_session=;/)
      expect(header).toContain('Expires=Thu, 01 Jan 1970')
    })
  })

  describe('GET /auth/:provider with ?next=', () => {
    it('opens the notebook page the person came from after the sign-in', async () => {
      const start = await request(server()).get('/auth/google').query({ next: '/app/topics/t1' })
      const state = new URL(start.headers.location).searchParams.get('state')!

      const response = await request(server())
        .get('/auth/google/callback')
        .query({ code: 'the-code', state })
        .set('Cookie', [cookieOf(start, 'vn_oauth_state')!, cookieOf(start, 'vn_oauth_next')!])

      expect(response.headers.location).toBe(`${APP}/app/topics/t1`)
    })

    it('keeps a long capture address, such as a word picked up on another site', async () => {
      const next = `/app/capture?${new URLSearchParams({
        term: 'petrichor',
        context: 'The street smelled of petrichor after the storm. '.repeat(10),
        url: 'https://news.example/articles/2026/12/a-long-article-name?utm_source=feed',
        title: 'A long article title',
      })}`
      expect(next.length).toBeGreaterThan(500)
      const start = await request(server()).get('/auth/google').query({ next })
      const state = new URL(start.headers.location).searchParams.get('state')!

      const response = await request(server())
        .get('/auth/google/callback')
        .query({ code: 'the-code', state })
        .set('Cookie', [cookieOf(start, 'vn_oauth_state')!, cookieOf(start, 'vn_oauth_next')!])

      expect(response.headers.location).toBe(`${APP}${next}`)
    })

    it.each(['https://evil.example/app', '//evil.example/app', '/login', '/app\\@evil'])(
      'ignores a next that is not a notebook page: %s',
      async (next) => {
        const start = await request(server()).get('/auth/google').query({ next })
        expect(cookieOf(start, 'vn_oauth_next')).toBeUndefined()
      },
    )
  })

  describe('POST /auth/sign-up', () => {
    const ADA = { name: '  Ada Lovelace ', email: ' Ada@Example.COM ', password: 'correct horse' }

    it('makes an email account, signs the person in and answers 201 with them', async () => {
      const response = await request(server()).post('/auth/sign-up').send(ADA)

      expect(response.status).toBe(201)
      expect(response.body).toEqual({
        user: {
          id: expect.stringMatching(UUID_SHAPE),
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          avatarUrl: null,
          provider: 'email',
        },
      })
      expect(database.userRows).toHaveLength(1)
      expect(database.userRows[0]).toMatchObject({
        provider: 'email',
        providerId: 'ada@example.com',
        email: 'ada@example.com',
      })

      const header = cookieHeader(response, 'vn_session')
      expect(header).toContain('HttpOnly')
      expect(header).toContain('SameSite=Lax')
      // The cookie works like one from Google.
      const session = await request(server())
        .get('/auth/session')
        .set('Cookie', cookieOf(response, 'vn_session')!)
      expect(session.body).toEqual(response.body)
    })

    it('keeps only a salted scrypt hash of the password', async () => {
      await request(server()).post('/auth/sign-up').send(ADA)
      await request(server())
        .post('/auth/sign-up')
        .send({ ...ADA, email: 'twin@example.com' })

      const [first, second] = database.userRows.map((user) => user.passwordHash!)
      expect(first).toMatch(/^scrypt\$32768\$[\w-]+\$[\w-]+$/)
      expect(first).not.toContain('correct horse')
      // Same password, different salt.
      expect(first).not.toBe(second)
    })

    it('answers 409 for an email that already has an account, whatever its case', async () => {
      await request(server()).post('/auth/sign-up').send(ADA)

      const response = await request(server())
        .post('/auth/sign-up')
        .send({ ...ADA, email: 'ADA@example.com', password: 'another password' })

      expect(response.status).toBe(409)
      expect(response.body.message).toBe(
        'There is already an account with this email. Sign in instead.',
      )
      expect(database.userRows).toHaveLength(1)
      expect(cookieOf(response, 'vn_session')).toBeUndefined()
    })

    it('lets a Google user make an email account with the same email: two users', async () => {
      await signIn('google')

      const response = await request(server())
        .post('/auth/sign-up')
        .send({ ...ADA, email: 'sang@example.com' })

      expect(response.status).toBe(201)
      expect(database.userRows.map((user) => user.provider)).toEqual(['google', 'email'])
    })

    it.each([
      [
        'a password under 8 characters',
        { password: 'short12' },
        'Use at least 8 characters for your password.',
      ],
      [
        'a password over 128 characters',
        { password: 'x'.repeat(129) },
        'Password must be at most 128 characters.',
      ],
      ['no name', { name: '   ' }, 'Name must not be empty.'],
      [
        'a name over 120 characters',
        { name: 'n'.repeat(121) },
        'Name must be at most 120 characters.',
      ],
      [
        'an email without the shape of one',
        { email: 'ada.example.com' },
        'That does not look like an email address.',
      ],
      ['no email', { email: undefined }, 'Email is required.'],
    ])('answers 400 for %s', async (_description, change, message) => {
      const response = await request(server())
        .post('/auth/sign-up')
        .send({ ...ADA, ...change })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual([message])
      expect(database.userRows).toEqual([])
    })

    it('answers 503 when the server has no SESSION_SECRET', async () => {
      env.SESSION_SECRET = ''

      const response = await request(server()).post('/auth/sign-up').send(ADA)

      expect(response.status).toBe(503)
      expect(database.userRows).toEqual([])
    })
  })

  describe('POST /auth/sign-in', () => {
    const ADA = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'correct horse' }

    beforeEach(async () => {
      await request(server()).post('/auth/sign-up').send(ADA)
    })

    it('signs the person in with the right password and answers 200 with them', async () => {
      const response = await request(server())
        .post('/auth/sign-in')
        .send({ email: '  ADA@example.com ', password: 'correct horse' })

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        user: {
          id: database.userRows[0].id,
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          avatarUrl: null,
          provider: 'email',
        },
      })
      const session = await request(server())
        .get('/auth/session')
        .set('Cookie', cookieOf(response, 'vn_session')!)
      expect(session.body).toEqual(response.body)
    })

    it.each([
      ['a wrong password', { email: 'ada@example.com', password: 'Correct horse' }],
      ['an email without an account', { email: 'nobody@example.com', password: 'correct horse' }],
      ['the email of a Google account', { email: 'sang@example.com', password: 'correct horse' }],
    ])('answers 401 with the same words for %s', async (_description, body) => {
      await signIn('google')

      const response = await request(server()).post('/auth/sign-in').send(body)

      expect(response.status).toBe(401)
      expect(response.body).toEqual({
        statusCode: 401,
        message: 'Wrong email or password.',
        error: 'Unauthorized',
      })
      expect(cookieOf(response, 'vn_session')).toBeUndefined()
    })

    it('answers 400 when the password is missing', async () => {
      const response = await request(server())
        .post('/auth/sign-in')
        .send({ email: 'ada@example.com' })

      expect(response.status).toBe(400)
      expect(response.body.message).toEqual(['Password is required.'])
    })
  })

  describe('the first user', () => {
    beforeEach(() => {
      // Rows from before there were accounts.
      database.wordRows = [ownerlessWord('serendipity'), ownerlessWord('petrichor')]
      database.topicRows = [ownerlessTopic('Travel')]
    })

    it('gets every word and topic that belongs to nobody, by email', async () => {
      const response = await request(server())
        .post('/auth/sign-up')
        .send({ name: 'Ada', email: 'ada@example.com', password: 'correct horse' })

      const id = response.body.user.id as string
      expect(database.wordRows.map((word) => word.userId)).toEqual([id, id])
      expect(database.topicRows.map((topic) => topic.userId)).toEqual([id])
    })

    it('gets them when signing in with Google as well', async () => {
      await signIn('google')

      const id = database.userRows[0].id
      expect(database.wordRows.map((word) => word.userId)).toEqual([id, id])
      expect(database.topicRows.map((topic) => topic.userId)).toEqual([id])
    })

    it('is the only one: later users start with nothing, and ownerless rows stay ownerless', async () => {
      await signIn('google')
      const first = database.userRows[0].id
      database.wordRows.push(ownerlessWord('later'))

      await request(server())
        .post('/auth/sign-up')
        .send({ name: 'Bob', email: 'bob@example.com', password: 'correct horse' })

      expect(database.wordRows.map((word) => word.userId)).toEqual([first, first, null])
      expect(database.topicRows.map((topic) => topic.userId)).toEqual([first])
    })

    it('does not claim anything again when signing in a second time', async () => {
      await signIn('google')
      database.wordRows.push(ownerlessWord('later'))

      await signIn('google')

      expect(database.wordRows.at(-1)!.userId).toBeNull()
    })
  })

  describe('the session guard', () => {
    it('answers 401 on a route for signed-in people when there is no cookie', async () => {
      const response = await request(server()).get('/probe')

      expect(response.status).toBe(401)
      expect(response.body).toEqual({
        statusCode: 401,
        message: 'Sign in to open your notebook.',
        error: 'Unauthorized',
      })
    })

    it('lets a signed-in person through, and tells the route who they are', async () => {
      const signedIn = await signIn('google')

      const response = await request(server())
        .get('/probe')
        .set('Cookie', cookieOf(signedIn, 'vn_session')!)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ id: database.userRows[0].id })
    })

    it('answers 401 for a cookie that was not made by this server', async () => {
      const forged = createSessionToken(crypto.randomUUID(), Date.now() + 60_000, 'guess')

      const response = await request(server()).get('/probe').set('Cookie', `vn_session=${forged}`)

      expect(response.status).toBe(401)
    })

    it('answers 401 when the user of the cookie is gone', async () => {
      const signedIn = await signIn('google')
      database.userRows = []

      const response = await request(server())
        .get('/probe')
        .set('Cookie', cookieOf(signedIn, 'vn_session')!)

      expect(response.status).toBe(401)
    })

    it('leaves a @Public() route open to anyone', async () => {
      const response = await request(server()).get('/probe/open')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ open: true })
    })
  })
})
