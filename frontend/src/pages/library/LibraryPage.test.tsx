import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { libraryApi } from '../../api/library.ts'
import type { LibraryListing } from '../../types/library.ts'
import { LibraryPage } from './LibraryPage.tsx'

vi.mock('../../api/library.ts', () => ({ libraryApi: { list: vi.fn(), get: vi.fn() } }))

const listLibrary = vi.mocked(libraryApi.list)

/** Three shared topics, the most recently shared first, the way the API returns them. */
const TOPICS: LibraryListing[] = [
  {
    id: 't3',
    name: 'At the airport',
    color: 'sky',
    description: 'From check-in to baggage claim.',
    sharedBy: 'Sang',
    wordCount: 4,
    publishedAt: '2026-03-05T10:00:00.000Z',
    preview: ['jet lag', 'layover'],
  },
  {
    id: 't2',
    name: 'Kitchen verbs',
    color: 'mint',
    description: null,
    sharedBy: null,
    wordCount: 1,
    publishedAt: '2026-03-04T10:00:00.000Z',
    preview: ['simmer'],
  },
  {
    id: 't1',
    name: 'Small talk',
    color: 'peach',
    description: 'Phrases for starting a conversation.',
    sharedBy: 'Linh',
    wordCount: 2,
    publishedAt: '2026-03-03T10:00:00.000Z',
    preview: ['catch up', 'break the ice'],
  },
]

/** Shows the current query string, so tests can check what the page wrote to the URL. */
function QueryString() {
  return <span data-testid="query-string">{useLocation().search}</span>
}

function renderAt(path = '/app/library') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/library" element={<LibraryPage />} />
      </Routes>
      <QueryString />
    </MemoryRouter>,
  )
}

/** The topic names on screen, in the order the cards are drawn. */
function shownNames() {
  return screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
}

beforeEach(() => {
  listLibrary.mockReset()
  listLibrary.mockResolvedValue(TOPICS)
})

describe('LibraryPage', () => {
  it('says it is loading, then shows the shared topics in the order they came', async () => {
    renderAt()
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the library…')

    await screen.findByRole('heading', { level: 2, name: 'At the airport' })

    expect(shownNames()).toEqual(['At the airport', 'Kitchen verbs', 'Small talk'])
    expect(screen.getByRole('status')).toHaveTextContent('3 topics, newest first')
  })

  it('draws each topic as one link to its page, with its details', async () => {
    renderAt()

    const card = await screen.findByRole('link', { name: /at the airport/i })

    expect(card).toHaveAttribute('href', '/app/library/t3')
    expect(card).toHaveTextContent('4 words')
    expect(card).toHaveTextContent('From check-in to baggage claim.')
    expect(card).toHaveTextContent('jet lag · layover')
    expect(card).toHaveTextContent('Shared by Sang')
  })

  it('says "Shared anonymously" for a topic without a name', async () => {
    renderAt()

    const card = await screen.findByRole('link', { name: /kitchen verbs/i })

    expect(card).toHaveTextContent('1 word')
    expect(card).toHaveTextContent('Shared anonymously')
  })

  it('narrows the shelf as you type, over name, description, sharer and words', async () => {
    const user = userEvent.setup()
    renderAt()
    await screen.findByRole('heading', { level: 2, name: 'At the airport' })
    const search = screen.getByRole('searchbox', { name: 'Search the library' })

    await user.type(search, 'KITCHEN')
    expect(shownNames()).toEqual(['Kitchen verbs'])
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 topics matches “KITCHEN”')
    expect(screen.getByTestId('query-string')).toHaveTextContent('?q=KITCHEN')

    await user.clear(search)
    await user.type(search, 'conversation')
    expect(shownNames()).toEqual(['Small talk'])

    await user.clear(search)
    await user.type(search, 'sang')
    expect(shownNames()).toEqual(['At the airport'])

    await user.clear(search)
    await user.type(search, 'layover')
    expect(shownNames()).toEqual(['At the airport'])
  })

  it('opens a link to a search already narrowed', async () => {
    renderAt('/app/library?q=talk')

    await screen.findByRole('heading', { level: 2, name: 'Small talk' })

    expect(shownNames()).toEqual(['Small talk'])
    expect(screen.getByRole('searchbox')).toHaveValue('talk')
  })

  it('says so when nothing matches, and shows everything again on request', async () => {
    const user = userEvent.setup()
    renderAt('/app/library?q=zzz')

    const message = (await screen.findByRole('heading', { name: 'No topics match' })).closest(
      'section',
    )!
    expect(message).toHaveTextContent('Nothing in the library matches “zzz”.')

    await user.click(within(message).getByRole('button', { name: 'Show all topics' }))

    expect(shownNames()).toEqual(['At the airport', 'Kitchen verbs', 'Small talk'])
    expect(screen.getByRole('searchbox')).toHaveFocus()
  })

  it('explains how a topic gets here when nothing is shared yet', async () => {
    listLibrary.mockResolvedValue([])
    renderAt()

    expect(
      await screen.findByRole('heading', { name: 'Nothing has been shared yet' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to your topics' })).toHaveAttribute('href', '/app')
    // Nothing to search yet.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('shows the error, and loads the library after "Try again"', async () => {
    const user = userEvent.setup()
    listLibrary.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderAt()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The library did not load')
    expect(alert).toHaveTextContent('Cannot reach the server.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { level: 2, name: 'At the airport' }),
    ).toBeInTheDocument()
  })
})
