import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'

const SESSION_KEY = 'vocab-notebook:session'
const ADA = { name: 'Ada', email: 'ada@example.com', avatarUrl: null, provider: 'email' }

/** What the fake server answers, by address. Anything else is a 404. */
let answers: Record<string, { status: number; body: unknown }> = {}
const fetchMock = vi.fn<typeof fetch>(async (input) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const answer = answers[url] ?? { status: 404, body: { message: 'Not found' } }
  return new Response(JSON.stringify(answer.body), {
    status: answer.status,
    headers: { 'Content-Type': 'application/json' },
  })
})

/** Puts a session in the browser's storage, the way a sign-in does. */
function rememberSignIn() {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(ADA))
}

beforeEach(() => {
  window.localStorage.clear()
  fetchMock.mockClear()
  answers = {
    '/api/auth/session': { status: 200, body: { user: null } },
    '/api/topics': { status: 200, body: [] },
    '/api/words': { status: 200, body: [] },
    '/api/library': { status: 200, body: [] },
  }
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App', () => {
  // Each page's code is downloaded when it is first opened, so the pages are found with
  // findBy…, which waits for them.
  it('shows the landing page at the root', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/every word/i)
  })

  it('shows notebook pages inside the app frame', async () => {
    rememberSignIn()
    renderAt('/app/words/some-id/edit')
    expect(await screen.findByRole('link', { name: 'Topics' })).toHaveAttribute('href', '/app')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('no longer has a page for adding a word', async () => {
    renderAt('/app/new')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/not found/i)
  })

  it('shows the not-found page for an unknown address', async () => {
    renderAt('/nowhere')
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/not found/i)
  })

  describe('signing in', () => {
    it('sends a signed-out person from a notebook page to sign in, remembering the page', async () => {
      renderAt('/app/topics/t1?sort=az')

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Welcome back' }),
      ).toBeInTheDocument()
      // The page to come back to rides along, to the email form and to Google alike.
      expect(screen.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
        'href',
        `/api/auth/google?next=${encodeURIComponent('/app/topics/t1?sort=az')}`,
      )
    })

    it('brings them back to that page after signing in', async () => {
      answers['/api/auth/sign-in'] = { status: 200, body: { user: { id: 'u1', ...ADA } } }
      const user = userEvent.setup()
      renderAt('/app/topics/t1')

      await user.type(await screen.findByLabelText('Email'), 'ada@example.com')
      await user.type(screen.getByLabelText('Password', { selector: 'input' }), 'correct horse')
      await user.click(screen.getByRole('button', { name: 'Sign in' }))

      // The topic's page is back, after the mascots' short celebration. (The fake server
      // knows no topics, so it says this one is missing.)
      expect(
        await screen.findByRole(
          'heading',
          { name: 'This topic is not in your notebook' },
          { timeout: 3000 },
        ),
      ).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument()
    })

    it('waits for the server before deciding: a session cookie from Google lets the person in', async () => {
      answers['/api/auth/session'] = {
        status: 200,
        body: { user: { id: 'u1', ...ADA, provider: 'google' } },
      }

      // A fresh page load: the server has not been asked yet in this one.
      vi.resetModules()
      const { App: FreshApp } = await import('./App.tsx')
      render(
        <MemoryRouter initialEntries={['/app']}>
          <FreshApp />
        </MemoryRouter>,
      )

      expect(await screen.findByRole('heading', { name: 'Your topics' })).toBeInTheDocument()
    })

    it('sends the person to sign in when the server says the session is over (401)', async () => {
      rememberSignIn()
      answers['/api/topics'] = {
        status: 401,
        body: { statusCode: 401, message: 'Sign in to open your notebook.' },
      }

      renderAt('/app')

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Welcome back' }),
      ).toBeInTheDocument()
      expect(window.localStorage.getItem(SESSION_KEY)).toBeNull()
    })

    it('lets anyone read the library without signing in', async () => {
      renderAt('/app/library')

      expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('Welcome back')
      await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/library', expect.anything()))
      expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument()
    })
  })
})
