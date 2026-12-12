import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readStoredSession, signIn, signOut, signUp, socialSignInUrl, syncSession } from './auth.ts'
import { ApiError, request } from './http.ts'

const SESSION_KEY = 'vocab-notebook:session'

const SANG = {
  name: 'Sang Truong',
  email: 'sang@example.com',
  avatarUrl: 'https://pictures.example/sang.jpg',
  provider: 'google',
}

/** The server, as far as `fetch` is concerned. Each test says what it answers. */
const fetchMock = vi.fn<typeof fetch>()

/** Makes GET /api/auth/session answer with this user (null: nobody is signed in). */
function serverSays(user: object | null) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ user }), { headers: { 'Content-Type': 'application/json' } }),
  )
}

/** What this browser remembers, as an object. */
const stored = () => JSON.parse(readStoredSession() ?? 'null') as unknown

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  window.localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Makes the next answer of the server this status and JSON body. */
function serverAnswers(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

describe('socialSignInUrl', () => {
  it('points at the server, one address per provider', () => {
    expect(socialSignInUrl('google')).toBe('/api/auth/google')
    expect(socialSignInUrl('facebook')).toBe('/api/auth/facebook')
  })

  it('passes on the notebook page to open afterwards', () => {
    expect(socialSignInUrl('google', '/app/topics/t1?x=1')).toBe(
      '/api/auth/google?next=%2Fapp%2Ftopics%2Ft1%3Fx%3D1',
    )
  })
})

describe('signIn', () => {
  it('sends the email and password and remembers who the server says signed in', async () => {
    const ada = { name: 'Ada', email: 'ada@example.com', avatarUrl: null, provider: 'email' }
    serverAnswers(200, { user: { id: 'u1', ...ada } })

    await signIn({ email: 'ada@example.com', password: 'correct horse' })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/sign-in',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'ada@example.com', password: 'correct horse' }),
      }),
    )
    expect(stored()).toEqual(ada)
  })

  it('rejects with the server’s words, and remembers nobody', async () => {
    serverAnswers(401, { statusCode: 401, message: 'Wrong email or password.' })

    const failure = signIn({ email: 'ada@example.com', password: 'wrong' })

    await expect(failure).rejects.toEqual(new ApiError(401, 'Wrong email or password.'))
    expect(stored()).toBeNull()
  })
})

describe('signUp', () => {
  it('sends the name, email and password and remembers the new account', async () => {
    const ada = { name: 'Ada', email: 'ada@example.com', avatarUrl: null, provider: 'email' }
    serverAnswers(201, { user: { id: 'u1', ...ada } })

    await signUp({ name: 'Ada', email: 'ada@example.com', password: 'correct horse' })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/sign-up',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'Ada', email: 'ada@example.com', password: 'correct horse' }),
      }),
    )
    expect(stored()).toEqual(ada)
  })

  it('rejects with the server’s words when the email has an account', async () => {
    const message = 'There is already an account with this email. Sign in instead.'
    serverAnswers(409, { statusCode: 409, message })

    const failure = signUp({ name: 'Ada', email: 'ada@example.com', password: 'correct horse' })

    await expect(failure).rejects.toEqual(new ApiError(409, message))
  })
})

describe('a 401 from the notebook API', () => {
  it('forgets the session, so the notebook pages send the person to sign in', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    serverAnswers(401, { statusCode: 401, message: 'Sign in to open your notebook.' })

    await expect(request('/api/words')).rejects.toBeInstanceOf(ApiError)

    expect(stored()).toBeNull()
  })

  it('does not count a 401 from the sign-in routes, which the sign-in page shows itself', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    serverAnswers(401, { statusCode: 401, message: 'Wrong email or password.' })

    await expect(request('/api/auth/sign-in', { method: 'POST' })).rejects.toBeInstanceOf(ApiError)

    expect(stored()).toEqual(SANG)
  })
})

describe('syncSession', () => {
  it('remembers who the server says is signed in', async () => {
    serverSays({ id: 'u1', ...SANG })

    await syncSession()

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything())
    // Only what the top bar shows is kept.
    expect(stored()).toEqual(SANG)
  })

  it('tells the page when the session changes, and only then', async () => {
    const changed = vi.fn()
    window.addEventListener('vocab-notebook:session-changed', changed)
    serverSays(SANG)

    await syncSession()
    await syncSession()

    expect(changed).toHaveBeenCalledTimes(1)
    window.removeEventListener('vocab-notebook:session-changed', changed)
  })

  it('forgets a sign-in the server no longer has', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    serverSays(null)

    await syncSession()

    expect(stored()).toBeNull()
  })

  it('forgets an email sign-in the server no longer has, too', async () => {
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ ...SANG, avatarUrl: null, provider: 'email' }),
    )
    serverSays(null)

    await syncSession()

    expect(stored()).toBeNull()
  })

  it('keeps what it remembers when the answer is not from the server', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([]), { headers: { 'Content-Type': 'application/json' } }),
    )

    await syncSession()

    expect(stored()).toEqual(SANG)
  })

  it('keeps what it remembers when the server cannot be reached', async () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await syncSession()

    expect(stored()).toEqual(SANG)
  })
})

describe('signOut', () => {
  it('forgets the sign-in here and on the server', () => {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(SANG))
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    signOut()

    expect(stored()).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/sign-out',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
