import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signOut, syncSession } from '../api/auth.ts'
import { topicsApi } from '../api/topics.ts'
import { wordsApi } from '../api/words.ts'
import type { Topic } from '../types/topic.ts'
import type { Word } from '../types/word.ts'
import { AppShell } from './AppShell.tsx'
import { RequireSignIn } from './RequireSignIn.tsx'
import { useNewWord, useWordSaved } from './newWord.ts'

// The "New word" pop-up of the top bar asks for the topics, and saves through the words API.
vi.mock('../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))
vi.mock('../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn() } }
})

const TRIPS: Topic = {
  id: 't1',
  name: 'Trips',
  color: 'sky',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 0,
  createdAt: '2026-01-01T10:00:00.000Z',
}

/** How many times the topic page was drawn from scratch, which is when it loads its words. */
let topicPageMounts = 0
/** The terms of the words the topic page heard were saved. */
let heardSaved: string[] = []
function TopicPageProbe() {
  useEffect(() => {
    topicPageMounts++
  }, [])
  useWordSaved((word) => heardSaved.push(word.term))
  const openNewWord = useNewWord()
  return (
    <>
      <h1>A topic</h1>
      {/* Like the topic page's own button: it opens the top bar's pop-up on another topic. */}
      <button type="button" onClick={() => openNewWord({ topicId: 't2' })}>
        Add to Work
      </button>
    </>
  )
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route
            path="/app"
            element={
              <>
                <h1>Your words</h1>
                <label>
                  Search <input />
                </label>
                <div contentEditable suppressContentEditableWarning>
                  Notes
                </div>
              </>
            }
          />
          <Route path="/app/topics/:id" element={<TopicPageProbe />} />
          <Route path="/app/words/:id" element={<h1>One word</h1>} />
          <Route path="/app/review" element={<h1>Review</h1>} />
          <Route path="/app/stats" element={<h1>Statistics</h1>} />
          <Route path="/app/library" element={<h1>Library</h1>} />
          <Route path="/app/library/:id" element={<h1>A shared topic</h1>} />
        </Route>
        <Route path="/login" element={<h1>Sign in</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

/** The sign-in page, showing the address it was opened at. */
function SignInProbe() {
  const location = useLocation()
  return <h1>Sign in at {`${location.pathname}${location.search}`}</h1>
}

/** The notebook behind RequireSignIn, as in App.tsx. */
function renderGuardedAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route element={<RequireSignIn />}>
            <Route path="/app" element={<h1>Your words</h1>} />
            <Route path="/app/stats" element={<h1>Statistics</h1>} />
          </Route>
        </Route>
        <Route path="/login" element={<SignInProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Puts a session in the browser's storage, the way a sign-in does. */
function signInAs(email: string) {
  window.localStorage.setItem('vocab-notebook:session', JSON.stringify({ email }))
}

describe('AppShell', () => {
  beforeEach(() => {
    vi.mocked(topicsApi.list).mockResolvedValue([TRIPS])
    vi.mocked(wordsApi.list).mockResolvedValue([])
    topicPageMounts = 0
    heardSaved = []
  })

  afterEach(() => {
    signOut()
  })

  it('has the topics in the middle of the top bar, marked as the current page', () => {
    renderAt('/app')
    const nav = screen.getByRole('navigation', { name: 'Notebook' })
    const topics = screen.getByRole('link', { name: 'Topics' })

    expect(nav).toContainElement(topics)
    expect(topics).toHaveAttribute('href', '/app')
    expect(topics).toHaveAttribute('aria-current', 'page')
    // Adding a word is a pop-up on the list now, not a page with its own link.
    expect(screen.queryByRole('link', { name: 'New word' })).not.toBeInTheDocument()
  })

  it('counts the page of a single word as part of the topics', () => {
    renderAt('/app/words/w-1')
    expect(screen.getByRole('link', { name: 'Topics' })).toHaveAttribute('aria-current', 'page')
  })

  it('links to the review, and marks it instead of the topics while reviewing', () => {
    renderAt('/app')
    const nav = screen.getByRole('navigation', { name: 'Notebook' })
    const review = screen.getByRole('link', { name: 'Review' })
    expect(nav).toContainElement(review)
    expect(review).toHaveAttribute('href', '/app/review')
    expect(review).not.toHaveAttribute('aria-current')
    cleanup()

    renderAt('/app/review?topic=t1')
    expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Topics' })).not.toHaveAttribute('aria-current')
  })

  it('links to the statistics, and marks them instead of the topics there', () => {
    renderAt('/app')
    const nav = screen.getByRole('navigation', { name: 'Notebook' })
    const stats = screen.getByRole('link', { name: 'Stats' })
    expect(nav).toContainElement(stats)
    expect(stats).toHaveAttribute('href', '/app/stats')
    expect(stats).not.toHaveAttribute('aria-current')
    cleanup()

    renderAt('/app/stats')
    expect(screen.getByRole('link', { name: 'Stats' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Topics' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Review' })).not.toHaveAttribute('aria-current')
  })

  it('links to the library, and marks it on the library and on a shared topic', () => {
    renderAt('/app')
    const nav = screen.getByRole('navigation', { name: 'Notebook' })
    const library = screen.getByRole('link', { name: 'Library' })
    expect(nav).toContainElement(library)
    expect(library).toHaveAttribute('href', '/app/library')
    expect(library).not.toHaveAttribute('aria-current')
    cleanup()

    for (const path of ['/app/library', '/app/library/t1']) {
      renderAt(path)
      expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page')
      expect(screen.getByRole('link', { name: 'Topics' })).not.toHaveAttribute('aria-current')
      cleanup()
    }
  })

  it('offers to sign in when nobody is signed in, and comes back to the page after', () => {
    renderAt('/app/library/t1')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?next=%2Fapp%2Flibrary%2Ft1',
    )
  })

  it('has no New word, no N shortcut and no Penny for someone not signed in', async () => {
    const user = userEvent.setup()
    renderAt('/app/library')
    expect(screen.queryByRole('button', { name: 'New word' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /ask penny/i })).not.toBeInTheDocument()

    await user.keyboard('n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('has New word and Penny once signed in', () => {
    signInAs('sang@example.com')
    renderAt('/app/library')
    expect(screen.getByRole('button', { name: 'New word' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /ask penny/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('shows who is signed in and signs them out from the menu', async () => {
    signInAs('sang@example.com')
    const user = userEvent.setup()
    renderAt('/app')

    const account = screen.getByRole('button', { name: 'Account: sang@example.com' })
    expect(account).toHaveTextContent('sang')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(account)
    expect(screen.getByRole('menu')).toHaveTextContent('sang@example.com')

    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.localStorage.getItem('vocab-notebook:session')).toBeNull()
  })

  it('sends someone who signs out to the plain sign-in page, not back to where they were', async () => {
    signInAs('sang@example.com')
    const user = userEvent.setup()
    renderGuardedAt('/app/stats')

    await user.click(screen.getByRole('button', { name: 'Account: sang@example.com' }))
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))

    expect(screen.getByRole('heading', { name: 'Sign in at /login' })).toBeInTheDocument()
  })

  it('still brings someone whose sign-in ran out back to the page they were on', async () => {
    // Signed out on purpose once, then signed in again: that choice is forgotten. Later the
    // server no longer knows them.
    let serverKnows = true
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (url === '/api/auth/sign-out') return new Response(null, { status: 204 })
      return Response.json({ user: serverKnows ? { email: 'sang@example.com' } : null })
    })
    signOut()
    await syncSession()
    serverKnows = false
    window.localStorage.removeItem('vocab-notebook:session')

    renderGuardedAt('/app/stats')

    expect(
      await screen.findByRole('heading', { name: 'Sign in at /login?next=%2Fapp%2Fstats' }),
    ).toBeInTheDocument()
    fetchMock.mockRestore()
  })

  it('shows the name and picture of someone signed in with Google or Facebook', async () => {
    window.localStorage.setItem(
      'vocab-notebook:session',
      JSON.stringify({
        name: 'Sang Truong',
        email: null,
        avatarUrl: 'https://pictures.example/sang.jpg',
        provider: 'facebook',
      }),
    )
    const user = userEvent.setup()
    const { container } = renderAt('/app')

    // No email to show: the account is named after the person.
    const account = screen.getByRole('button', { name: 'Account: Sang Truong' })
    expect(account).toHaveTextContent('Sang Truong')
    const picture = container.querySelector('img')!
    expect(picture).toHaveAttribute('src', 'https://pictures.example/sang.jpg')

    // A picture that does not load gives way to the first letter of the name.
    fireEvent.error(picture)
    expect(container.querySelector('img')).toBeNull()
    expect(account).toHaveTextContent('S')

    await user.click(account)
    expect(screen.getByRole('menu')).toHaveTextContent('Signed in as Sang Truong')
  })

  it('closes the account menu with Escape and returns focus to its button', async () => {
    signInAs('sang@example.com')
    const user = userEvent.setup()
    renderAt('/app')
    const account = screen.getByRole('button', { name: /^account/i })

    await user.click(account)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(account).toHaveFocus()
  })

  describe('adding a word from any page', () => {
    const dialog = () => screen.queryByRole('dialog', { name: 'New word' })
    const term = () => within(dialog()!).getByLabelText(/word or phrase/i)

    beforeEach(() => {
      signInAs('sang@example.com')
    })

    it('has a New word button in the top bar that tells its shortcut', async () => {
      const user = userEvent.setup()
      renderAt('/app/library')

      const button = screen.getByRole('button', { name: 'New word' })
      expect(button).toHaveAttribute('aria-keyshortcuts', 'N')
      expect(button).toHaveTextContent('N')

      await user.click(button)
      expect(dialog()).toBeInTheDocument()
      expect(term()).toHaveFocus()
    })

    it('opens the pop-up with the N key, without typing the n into it', async () => {
      const user = userEvent.setup()
      renderAt('/app/review')
      expect(dialog()).not.toBeInTheDocument()

      await user.keyboard('n')

      expect(dialog()).toBeInTheDocument()
      expect(term()).toHaveFocus()
      expect(term()).toHaveValue('')
    })

    it('ignores N while typing in a field or with Ctrl, Alt or ⌘ held', async () => {
      const user = userEvent.setup()
      renderAt('/app')

      await user.click(screen.getByRole('textbox', { name: 'Search' }))
      await user.keyboard('n')
      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('n')
      expect(dialog()).not.toBeInTheDocument()

      await user.click(screen.getByText('Notes'))
      await user.keyboard('n')
      expect(dialog()).not.toBeInTheDocument()

      // Back on the page itself.
      screen.getByRole('heading', { name: 'Your words' }).focus()
      ;(document.activeElement as HTMLElement).blur()
      for (const chord of ['{Control>}n{/Control}', '{Meta>}n{/Meta}', '{Alt>}n{/Alt}']) {
        await user.keyboard(chord)
        expect(dialog()).not.toBeInTheDocument()
      }

      await user.keyboard('n')
      expect(dialog()).toBeInTheDocument()
    })

    it('ignores N while a pop-up is open', async () => {
      const user = userEvent.setup()
      renderAt('/app/review')
      await user.keyboard('n')

      // Away from the fields, so only the open pop-up can stop the shortcut.
      within(dialog()!).getByRole('button', { name: 'Close' }).focus()
      await user.keyboard('n')

      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(term()).toHaveValue('')
    })

    it('starts the word in the topic whose page it is opened on, and shows it there', async () => {
      const user = userEvent.setup()
      vi.mocked(wordsApi.create).mockImplementation(async (input): Promise<Word> => ({
        id: 'w-new',
        ...input,
        createdAt: '2026-12-13T10:00:00.000Z',
      }))
      renderAt('/app/topics/t1')
      expect(topicPageMounts).toBe(1)

      await user.keyboard('n')
      const form = within(dialog()!)
      expect(term()).toHaveFocus()
      expect(await form.findByLabelText(/^topic/i)).toHaveValue('t1')

      await user.type(term(), 'layover')
      await user.type(form.getByLabelText(/^meaning/i), 'A short stop between flights.')
      await user.click(form.getByRole('button', { name: 'Save word' }))

      expect(wordsApi.create).toHaveBeenCalledWith(expect.objectContaining({ topicId: 't1' }))
      await vi.waitFor(() => expect(dialog()).not.toBeInTheDocument())
      // The page hears about the word and loads its words in place: it is not drawn again.
      expect(heardSaved).toEqual(['layover'])
      expect(topicPageMounts).toBe(1)
    })

    it('is the one pop-up a page opens, with the topic the page asks for', async () => {
      const user = userEvent.setup()
      vi.mocked(topicsApi.list).mockResolvedValue([
        TRIPS,
        { ...TRIPS, id: 't2', name: 'Work', color: 'mint' },
      ])
      renderAt('/app/topics/t1')

      await user.click(screen.getByRole('button', { name: 'Add to Work' }))

      expect(screen.getAllByRole('dialog')).toHaveLength(1)
      expect(document.querySelectorAll('form[aria-label="New word"]')).toHaveLength(1)
      expect(term()).toHaveFocus()
      expect(await within(dialog()!).findByLabelText(/^topic/i)).toHaveValue('t2')
    })
  })
})
