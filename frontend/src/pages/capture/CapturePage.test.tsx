import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../App.tsx'
import type { WordInput } from '../../types/word.ts'

const SESSION_KEY = 'vocab-notebook:session'
const ADA = { name: 'Ada', email: 'ada@example.com', avatarUrl: null, provider: 'email' }

/** The words the fake server was asked to create. */
let created: WordInput[] = []
/** Who the fake server says is signed in. */
let signedInUser: typeof ADA | null = null

/** A fake server: an empty notebook that keeps every word it is sent. */
const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = init?.method ?? 'GET'
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })

  if (url === '/api/words' && method === 'POST') {
    const word = JSON.parse(String(init?.body)) as WordInput
    created.push(word)
    return reply(201, { id: `w${created.length}`, ...word, createdAt: '2026-12-13T10:00:00Z' })
  }
  if (url === '/api/auth/session') {
    return reply(200, { user: signedInUser && { id: 'u1', ...signedInUser } })
  }
  if (['/api/words', '/api/topics', '/api/reviews/due'].includes(url)) return reply(200, [])
  return reply(404, { message: 'Not found' })
})

beforeEach(() => {
  window.localStorage.clear()
  created = []
  signedInUser = null
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderAt(path: string, { signedIn = true } = {}) {
  if (signedIn) {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(ADA))
    signedInUser = ADA
  }
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const capturePath = (query: Record<string, string>) => `/app/capture?${new URLSearchParams(query)}`

const FROM_BOOKMARKLET = capturePath({
  term: 'Petrichor',
  context: 'After the storm, petrichor filled the whole street.',
  url: 'https://example.com/rain',
  title: 'Rain words',
})

async function findPopUp() {
  return within(await screen.findByRole('dialog', { name: 'New word' }))
}

describe('CapturePage', () => {
  it('opens the "New word" pop-up filled in with the word and its sentence', async () => {
    renderAt(FROM_BOOKMARKLET)
    const popUp = await findPopUp()

    expect(popUp.getByLabelText(/word or phrase/i)).toHaveValue('petrichor')
    expect(popUp.getByLabelText(/^example/i)).toHaveValue(
      'After the storm, petrichor filled the whole street.',
    )
    // Where it was found goes in the notes, which show already.
    expect(popUp.getByLabelText(/^notes/i)).toHaveValue('From Rain words: https://example.com/rain')
    // The word is there already, so the meaning is next.
    expect(popUp.getByLabelText(/^meaning/i)).toHaveFocus()
    // Behind it (out of reach while the pop-up is open), where the word comes from.
    expect(screen.getByRole('link', { name: 'Rain words', hidden: true })).toHaveAttribute(
      'href',
      'https://example.com/rain',
    )
  })

  it('shows the saved word, with the way back to the article', async () => {
    const user = userEvent.setup()
    renderAt(FROM_BOOKMARKLET)
    const popUp = await findPopUp()

    await user.type(popUp.getByLabelText(/^meaning/i), 'The smell of rain on dry earth.')
    await user.click(popUp.getByRole('button', { name: 'Save word' }))

    expect(
      await screen.findByRole('heading', { name: 'Saved to your notebook' }),
    ).toBeInTheDocument()
    expect(created).toEqual([
      expect.objectContaining({
        term: 'petrichor',
        meaning: 'The smell of rain on dry earth.',
        example: 'After the storm, petrichor filled the whole street.',
        notes: 'From Rain words: https://example.com/rain',
      }),
    ])
    expect(screen.getByRole('link', { name: 'petrichor' })).toHaveAttribute('href', '/app/words/w1')
    expect(screen.getByRole('link', { name: 'Back to the article' })).toHaveAttribute(
      'href',
      'https://example.com/rain',
    )
    expect(screen.queryByRole('dialog', { name: 'New word' })).not.toBeInTheDocument()
  })

  it('goes to the notebook when the pop-up is closed without saving', async () => {
    const user = userEvent.setup()
    renderAt(FROM_BOOKMARKLET)
    const popUp = await findPopUp()

    await user.click(popUp.getByRole('button', { name: 'Close' }))

    expect(await screen.findByRole('heading', { name: 'Your topics' })).toBeInTheDocument()
    expect(created).toEqual([])
  })

  it('reads what the Share menu sends: words and the page’s address in one text', async () => {
    renderAt(
      `/app/capture?text=${encodeURIComponent('Some sentence https://example.com')}&title=Example`,
    )
    const popUp = await findPopUp()

    expect(popUp.getByLabelText(/word or phrase/i)).toHaveValue('some sentence')
    expect(screen.getByRole('link', { name: 'Example', hidden: true })).toHaveAttribute(
      'href',
      'https://example.com/',
    )
  })

  it('sends a signed-out person to sign in and keeps the whole address for afterwards', async () => {
    const long = capturePath({
      term: 'petrichor',
      context: 'The street smelled of petrichor after the storm, and nobody minded. '.repeat(6),
      url: 'https://news.example/articles/2026/12/a-rather-long-article-name?utm_source=feed',
      title: 'A long article title',
    })
    expect(long.length).toBeGreaterThan(500)
    renderAt(long, { signedIn: false })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome back' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
      'href',
      `/api/auth/google?next=${encodeURIComponent(long)}`,
    )
  })
})
