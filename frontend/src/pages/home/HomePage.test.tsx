import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { HomePage } from './HomePage.tsx'

// Replace the API with a fake `list`, but keep the real `ApiError` class: `useLoad` checks
// errors with `instanceof ApiError`.
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn() } }
})

const listWords = vi.mocked(wordsApi.list)

/** Three words, newest first, the way the API returns them. */
const WORDS: Word[] = [
  {
    id: 'w3',
    term: 'layover',
    meaning: 'A short stop between flights.',
    example: 'A six-hour layover in Doha.',
    tags: ['travel'],
    createdAt: '2026-03-05T10:00:00.000Z',
  },
  {
    id: 'w2',
    term: 'Giddy',
    meaning: 'Dizzy with happiness.',
    example: null,
    tags: ['feelings'],
    createdAt: '2026-02-11T10:00:00.000Z',
  },
  {
    id: 'w1',
    term: 'wanderlust',
    meaning: 'A strong urge to travel.',
    example: 'My wanderlust never rests.',
    tags: ['travel', 'feelings'],
    createdAt: '2026-01-20T10:00:00.000Z',
  },
]

/**
 * Stands in for the browser around the page: shows the current query string, so tests can
 * check what the page wrote to the URL, and has a Back button.
 */
function BrowserBar() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="query-string">{location.search}</span>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </>
  )
}

/** Renders the page at `path`. `earlierPath`, when given, is the page Back returns to. */
function renderAt(path: string, earlierPath?: string) {
  return render(
    <MemoryRouter initialEntries={earlierPath ? [earlierPath, path] : [path]}>
      <HomePage />
      <BrowserBar />
    </MemoryRouter>,
  )
}

/** The terms on screen, in the order the cards are drawn. */
function shownTerms() {
  return screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
}

/** Waits until the words are on screen. */
async function waitForList() {
  await screen.findByRole('heading', { level: 2, name: 'layover' })
}

beforeEach(() => {
  listWords.mockReset()
  listWords.mockResolvedValue(WORDS)
})

describe('HomePage', () => {
  it('shows a loading state, then the words with their count', async () => {
    renderAt('/app')

    expect(screen.getByRole('status')).toHaveTextContent('Loading your words…')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()

    await waitForList()
    expect(screen.getByRole('heading', { level: 1, name: 'Your words' })).toBeInTheDocument()
    expect(screen.getByText('3 words so far')).toBeInTheDocument()
    expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
    expect(screen.getByRole('status')).toHaveTextContent('3 words, newest first')
  })

  it('draws each word as one link to its page, with its details', async () => {
    renderAt('/app')
    await waitForList()

    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/app/words/w3',
      '/app/words/w2',
      '/app/words/w1',
    ])

    const card = within(screen.getByRole('link', { name: /wanderlust/ }))
    expect(card.getByText('A strong urge to travel.')).toBeInTheDocument()
    expect(card.getByText('My wanderlust never rests.')).toBeInTheDocument()
    expect(card.getByText('#travel')).toBeInTheDocument()
    expect(card.getByText('#feelings')).toBeInTheDocument()
    expect(card.getByText('20 Jan 2026')).toBeInTheDocument()
  })

  it('invites the first word when the notebook is empty', async () => {
    listWords.mockResolvedValue([])
    renderAt('/app')

    expect(await screen.findByRole('heading', { name: 'No words yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add your first word' })).toHaveAttribute(
      'href',
      '/app/new',
    )
    // Nothing to search or filter yet.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('shows the error, and loads the words after "Try again"', async () => {
    const user = userEvent.setup()
    listWords.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderAt('/app')

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(shownTerms()).not.toContain('layover')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await waitForList()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(listWords).toHaveBeenCalledTimes(2)
  })

  it('narrows the list as you type, over term, meaning and example, ignoring case', async () => {
    const user = userEvent.setup()
    renderAt('/app')
    await waitForList()
    const search = screen.getByRole('searchbox', { name: 'Search your words' })

    await user.type(search, 'GIDDY') // a term, in another case
    expect(shownTerms()).toEqual(['Giddy'])
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 words')
    expect(screen.getByTestId('query-string')).toHaveTextContent('?q=GIDDY')

    await user.clear(search)
    await user.type(search, 'urge to') // part of a meaning
    expect(shownTerms()).toEqual(['wanderlust'])

    await user.clear(search)
    await user.type(search, 'doha') // part of an example
    expect(shownTerms()).toEqual(['layover'])

    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(shownTerms()).toHaveLength(3)
    expect(screen.getByTestId('query-string')).toBeEmptyDOMElement()
  })

  it('filters by one tag at a time', async () => {
    const user = userEvent.setup()
    renderAt('/app')
    await waitForList()

    // One chip per tag in the notebook, each with its number of words.
    const all = screen.getByRole('button', { name: 'All 3 words' })
    const travel = screen.getByRole('button', { name: '#travel 2 words' })
    const feelings = screen.getByRole('button', { name: '#feelings 2 words' })
    expect(all).toHaveAttribute('aria-pressed', 'true')

    await user.click(travel)
    expect(shownTerms()).toEqual(['layover', 'wanderlust'])
    expect(travel).toHaveAttribute('aria-pressed', 'true')
    expect(all).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('query-string')).toHaveTextContent('?tag=travel')

    await user.click(feelings)
    expect(shownTerms()).toEqual(['Giddy', 'wanderlust'])
    expect(travel).toHaveAttribute('aria-pressed', 'false')

    await user.click(all)
    expect(shownTerms()).toHaveLength(3)
    expect(screen.getByTestId('query-string')).toBeEmptyDOMElement()
  })

  it('combines search and tag, and offers "Clear filters" when nothing matches', async () => {
    const user = userEvent.setup()
    renderAt('/app')
    await waitForList()
    const search = screen.getByRole('searchbox')

    await user.click(screen.getByRole('button', { name: /#travel/ }))
    await user.type(search, 'urge')
    expect(shownTerms()).toEqual(['wanderlust'])

    // "Giddy" exists, but not under #travel.
    await user.clear(search)
    await user.type(search, 'giddy')
    expect(screen.getByRole('heading', { name: 'No words match' })).toBeInTheDocument()
    expect(screen.getByText('Nothing matches “giddy” in #travel.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 of 3 words')

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(shownTerms()).toHaveLength(3)
    expect(search).toHaveValue('')
    expect(search).toHaveFocus() // the button is gone, so the focus moves to the search box
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('query-string')).toBeEmptyDOMElement()
  })

  it('sorts A–Z on request and newest first by default', async () => {
    const user = userEvent.setup()
    renderAt('/app')
    await waitForList()
    const newest = screen.getByRole('button', { name: 'Newest' })
    const alphabetical = screen.getByRole('button', { name: 'A–Z' })
    expect(newest).toHaveAttribute('aria-pressed', 'true')

    await user.click(alphabetical)
    // Capital "Giddy" sorts among the lower-case terms, not before them.
    expect(shownTerms()).toEqual(['Giddy', 'layover', 'wanderlust'])
    expect(alphabetical).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('query-string')).toHaveTextContent('?sort=az')

    await user.click(newest)
    expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
    expect(screen.getByTestId('query-string')).toBeEmptyDOMElement()
  })

  it('applies the filters found in the URL', async () => {
    renderAt('/app?tag=feelings&sort=az&q=dizzy')
    await screen.findByRole('heading', { level: 2, name: 'Giddy' })

    expect(shownTerms()).toEqual(['Giddy'])
    expect(screen.getByRole('searchbox')).toHaveValue('dizzy')
    expect(screen.getByRole('button', { name: /#feelings/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not add a history entry per keystroke, and follows the URL on Back', async () => {
    const user = userEvent.setup()
    renderAt('/app', '/app?tag=travel')
    await waitForList()
    const search = screen.getByRole('searchbox')

    await user.type(search, 'giddy')
    expect(shownTerms()).toEqual(['Giddy'])

    // One step back leaves the whole search behind, not just its last letter.
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByTestId('query-string')).toHaveTextContent('?tag=travel')
    expect(search).toHaveValue('')
    expect(shownTerms()).toEqual(['layover', 'wanderlust'])
  })

  it('opens a tag link such as /app?tag=travel already filtered', async () => {
    renderAt('/app?tag=travel')
    await waitForList()

    expect(shownTerms()).toEqual(['layover', 'wanderlust'])
    expect(screen.getByRole('button', { name: /#travel/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps a chip for a tag from the URL that no word has any more', async () => {
    renderAt('/app?tag=cooking')

    expect(await screen.findByText('No words are tagged #cooking.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '#cooking 0 words' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })
})
