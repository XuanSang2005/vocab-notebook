import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import { NewWordProvider } from '../../components/NewWordProvider.tsx'
import type { MasteryMap } from '../../types/mastery.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { TopicPage } from './TopicPage.tsx'

// Replace the API with a fake `list`, but keep the real `ApiError` class: `useLoad` checks
// errors with `instanceof ApiError`.
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), import: vi.fn() } }
})

vi.mock('../../api/topics.ts', () => ({
  topicsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    share: vi.fn(),
    unshare: vi.fn(),
  },
}))

vi.mock('../../api/reviews.ts', () => ({
  reviewsApi: { mastery: vi.fn() },
}))

const listWords = vi.mocked(wordsApi.list)
const createWord = vi.mocked(wordsApi.create)
const listTopics = vi.mocked(topicsApi.list)
const removeTopic = vi.mocked(topicsApi.remove)
const shareTopic = vi.mocked(topicsApi.share)
const unshareTopic = vi.mocked(topicsApi.unshare)
const getMastery = vi.mocked(reviewsApi.mastery)

/** The topic every test word belongs to, and a second one to tell them apart. */
const TRIPS: Topic = {
  id: 't1',
  name: 'Trips',
  color: 'sky',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 3,
  createdAt: '2026-01-01T10:00:00.000Z',
}
const WORK: Topic = {
  id: 't2',
  name: 'Work',
  color: 'mint',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 0,
  createdAt: '2026-01-02T10:00:00.000Z',
}

/** The address of the topic page under test. */
const PAGE = '/app/topics/t1'

/** Three words, newest first, the way the API returns them. */
const WORDS: Word[] = [
  {
    id: 'w3',
    term: 'layover',
    meaning: 'A short stop between flights.',
    example: 'A six-hour layover in Doha.',
    tags: ['travel'],
    topicId: 't1',
    createdAt: '2026-03-05T10:00:00.000Z',
  },
  {
    id: 'w2',
    term: 'Giddy',
    meaning: 'Dizzy with happiness.',
    example: null,
    tags: ['feelings'],
    topicId: 't1',
    createdAt: '2026-02-11T10:00:00.000Z',
  },
  {
    id: 'w1',
    term: 'wanderlust',
    meaning: 'A strong urge to travel.',
    example: 'My wanderlust never rests.',
    tags: ['travel', 'feelings'],
    topicId: 't1',
    createdAt: '2026-01-20T10:00:00.000Z',
  },
]

const DAY = 24 * 60 * 60 * 1000

/**
 * How well the words are known: layover is familiar, Giddy mastered, and wanderlust is not in
 * the map at all, so it counts as new. Due times are a little past a whole number of days, so
 * "in 4 days" does not depend on how long the test takes.
 */
function masteryMap(): MasteryMap {
  return {
    w3: {
      level: 'familiar',
      due: new Date(Date.now() + 4 * DAY + 60_000).toISOString(),
      lapses: 0,
    },
    w2: { level: 'mastered', due: new Date(Date.now() + 40 * DAY).toISOString(), lapses: 1 },
  }
}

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

/**
 * Renders the page at `path`. `earlierPath`, when given, is the page Back returns to. The
 * provider holds the "New word" pop-up, as AppShell does in the app.
 */
function renderAt(path: string, earlierPath?: string) {
  return render(
    <MemoryRouter initialEntries={earlierPath ? [earlierPath, path] : [path]}>
      <NewWordProvider>
        <Routes>
          <Route path="/app/topics/:id" element={<TopicPage />} />
          <Route path="/app" element={<h1>All topics</h1>} />
        </Routes>
      </NewWordProvider>
      <BrowserBar />
    </MemoryRouter>,
  )
}

/** The terms on screen, in the order the cards are drawn. */
function shownTerms() {
  return screen
    .queryAllByRole('heading', { level: 2 })
    .filter((heading) => !heading.closest('dialog'))
    .map((heading) => heading.textContent)
}

/** Waits until the words are on screen. */
async function waitForList() {
  await screen.findByRole('heading', { level: 2, name: 'layover' })
}

beforeEach(() => {
  listWords.mockReset()
  createWord.mockReset()
  listTopics.mockReset()
  removeTopic.mockReset()
  shareTopic.mockReset()
  unshareTopic.mockReset()
  getMastery.mockReset()
  listWords.mockResolvedValue(WORDS)
  listTopics.mockResolvedValue([TRIPS, WORK])
  getMastery.mockResolvedValue(masteryMap())
})

describe('TopicPage', () => {
  it('shows a loading state, then the words with their count', async () => {
    renderAt(PAGE)

    expect(screen.getByRole('status')).toHaveTextContent('Loading the topic…')

    await waitForList()
    expect(screen.getByRole('heading', { level: 1, name: 'Trips' })).toBeInTheDocument()
    expect(screen.getByText('Topic · 3 words')).toBeInTheDocument()
    expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
    expect(screen.getByRole('status')).toHaveTextContent('3 words, newest first')
  })

  it('draws each word as one row whose term links to its page, with its details', async () => {
    renderAt(PAGE)
    await waitForList()

    const links = screen.getAllByRole('link').filter((link) => link.closest('li'))
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/app/words/w3',
      '/app/words/w2',
      '/app/words/w1',
    ])

    // The link is named by the term alone; the rest of the row is read after it.
    const link = screen.getByRole('link', { name: 'wanderlust' })
    const card = within(link.closest('li')!)
    expect(card.getByText('A strong urge to travel.')).toBeInTheDocument()
    expect(card.getByText('My wanderlust never rests.')).toBeInTheDocument()
    expect(card.getByText('#travel')).toBeInTheDocument()
    expect(card.getByText('#feelings')).toBeInTheDocument()
  })

  it('shows only the words of this topic', async () => {
    listWords.mockResolvedValue([
      ...WORDS,
      { ...WORDS[0]!, id: 'w9', term: 'deadline', topicId: 't2' },
      { ...WORDS[0]!, id: 'w8', term: 'loose word', topicId: null },
    ])
    renderAt(PAGE)
    await waitForList()

    expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
  })

  it('shows the words without a topic at /app/topics/unsorted', async () => {
    listWords.mockResolvedValue([
      ...WORDS,
      { ...WORDS[0]!, id: 'w8', term: 'loose word', topicId: null },
    ])
    renderAt('/app/topics/unsorted')

    expect(await screen.findByRole('heading', { level: 1, name: 'Unsorted' })).toBeInTheDocument()
    expect(shownTerms()).toEqual(['loose word'])
    // There is nothing to rename or delete here.
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review these words' })).toHaveAttribute(
      'href',
      '/app/review?topic=unsorted',
    )
  })

  it('links to a review of the words in this topic', async () => {
    renderAt(PAGE)
    await waitForList()

    expect(screen.getByRole('link', { name: 'Review these words' })).toHaveAttribute(
      'href',
      '/app/review?topic=t1',
    )
  })

  it('imports words into this topic and loads them into the list', async () => {
    const user = userEvent.setup()
    vi.mocked(wordsApi.import).mockResolvedValue({ created: 1, skipped: [] })
    renderAt(PAGE)
    await waitForList()

    await user.click(screen.getByRole('button', { name: 'Import' }))
    const dialog = screen.getByRole('dialog', { name: 'Import words' })
    await within(dialog).findByRole('option', { name: 'Trips', selected: true })
    await user.click(within(dialog).getByLabelText('Paste your words'))
    await user.paste('itinerary\ta plan of a journey')
    listWords.mockResolvedValue([{ ...WORDS[0], id: 'w4', term: 'itinerary' }, ...WORDS])
    await user.click(within(dialog).getByRole('button', { name: 'Import 1 word' }))

    expect(wordsApi.import).toHaveBeenCalledWith({
      topicId: 't1',
      words: [expect.objectContaining({ term: 'itinerary' })],
    })
    expect(await screen.findByRole('heading', { level: 2, name: 'itinerary' })).toBeInTheDocument()
    // Already on the topic's page: no link to it.
    expect(within(dialog).queryByRole('link', { name: 'Open Trips' })).not.toBeInTheDocument()
  })

  it('offers to export the words of this topic', async () => {
    const user = userEvent.setup()
    renderAt(PAGE)
    await waitForList()

    await user.click(screen.getByRole('button', { name: 'Export' }))

    const dialog = screen.getByRole('dialog', { name: 'Export words' })
    expect(await within(dialog).findByText('3 words from Trips.')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Download for Anki' })).toBeEnabled()
  })

  it('says so when the topic does not exist', async () => {
    renderAt('/app/topics/gone')

    expect(
      await screen.findByRole('heading', { name: 'This topic is not in your notebook' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all your topics' })).toHaveAttribute(
      'href',
      '/app',
    )
  })

  it('deletes the topic after asking, and goes back to all topics', async () => {
    const user = userEvent.setup()
    removeTopic.mockResolvedValue()
    renderAt(PAGE)
    await waitForList()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const question = screen.getByRole('group', { name: 'Delete this topic?' })
    expect(question).toHaveTextContent('Its 3 words will stay in your notebook, unsorted.')
    expect(removeTopic).not.toHaveBeenCalled()

    await user.click(within(question).getByRole('button', { name: 'Delete topic' }))

    expect(removeTopic).toHaveBeenCalledWith('t1')
    expect(await screen.findByRole('heading', { name: 'All topics' })).toBeInTheDocument()
  })

  it('invites the first word when the topic is empty', async () => {
    listWords.mockResolvedValue([])
    renderAt(PAGE)

    expect(
      await screen.findByRole('heading', { name: 'No words in this topic yet' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New word' })).toBeInTheDocument()
    // Nothing to search, filter or review yet.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review these words' })).not.toBeInTheDocument()
  })

  it('shows the error, and loads the words after "Try again"', async () => {
    const user = userEvent.setup()
    listWords.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderAt(PAGE)

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(shownTerms()).not.toContain('layover')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await waitForList()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(listWords).toHaveBeenCalledTimes(2)
  })

  it('narrows the list as you type, over term, meaning and example, ignoring case', async () => {
    const user = userEvent.setup()
    renderAt(PAGE)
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
    renderAt(PAGE)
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
    renderAt(PAGE)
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
    expect(shownTerms()).not.toContain('layover')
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
    renderAt(PAGE)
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
    renderAt(`${PAGE}?tag=feelings&sort=az&q=dizzy`)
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
    renderAt(PAGE, `${PAGE}?tag=travel`)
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

  it('opens a tag link such as ?tag=travel already filtered', async () => {
    renderAt(`${PAGE}?tag=travel`)
    await waitForList()

    expect(shownTerms()).toEqual(['layover', 'wanderlust'])
    expect(screen.getByRole('button', { name: /#travel/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps a chip for a tag from the URL that no word has any more', async () => {
    renderAt(`${PAGE}?tag=cooking`)

    expect(await screen.findByText('No words are tagged #cooking.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '#cooking 0 words' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
  })

  describe('how well each word is known', () => {
    /** The group of level buttons, once the mastery map has loaded. */
    function levelFilter() {
      return screen.getByRole('group', { name: 'Filter by how well you know them' })
    }

    it("asks for this topic's mastery, or for the unsorted words'", async () => {
      renderAt(PAGE)
      await waitForList()
      expect(getMastery).toHaveBeenCalledWith('t1')

      listWords.mockResolvedValue([{ ...WORDS[0]!, topicId: null }])
      renderAt('/app/topics/unsorted')
      await screen.findAllByRole('heading', { level: 2, name: 'layover' })
      expect(getMastery).toHaveBeenLastCalledWith('unsorted')
    })

    it('shows the words at once, then a quiet indicator and the level filter once loaded', async () => {
      let resolve: (map: MasteryMap) => void = () => {}
      getMastery.mockReturnValue(new Promise((done) => (resolve = done)))
      renderAt(PAGE)
      await waitForList()

      expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
      expect(screen.queryByRole('group', { name: /how well/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('img', { name: /due|reviewed/ })).not.toBeInTheDocument()

      resolve(masteryMap())

      const filter = within(await screen.findByRole('group', { name: /how well/ }))
      expect(filter.getByRole('button', { name: 'Any level 3 words' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(filter.getByRole('button', { name: 'New 1 word' })).toBeInTheDocument()
      expect(filter.getByRole('button', { name: 'Learning 0 words' })).toBeInTheDocument()
      expect(filter.getByRole('button', { name: 'Familiar 1 word' })).toBeInTheDocument()
      expect(filter.getByRole('button', { name: 'Mastered 1 word' })).toBeInTheDocument()

      const row = (term: string) => within(screen.getByRole('link', { name: term }).closest('li')!)
      const familiar = row('layover').getByRole('img', { name: 'Familiar — due in 4 days' })
      expect(familiar).toHaveAttribute('title', 'Familiar — due in 4 days')
      expect(
        row('Giddy').getByRole('img', { name: 'Mastered — due in 1 month, forgotten once' }),
      ).toBeInTheDocument()
      expect(
        row('wanderlust').getByRole('img', { name: 'New — not reviewed yet' }),
      ).toBeInTheDocument()
    })

    it('filters by level, kept in the URL, together with the tag and the search', async () => {
      const user = userEvent.setup()
      renderAt(PAGE)
      await screen.findByRole('group', { name: /how well/ })

      await user.click(within(levelFilter()).getByRole('button', { name: /^Mastered/ }))
      expect(shownTerms()).toEqual(['Giddy'])
      expect(screen.getByTestId('query-string')).toHaveTextContent('?mastery=mastered')
      expect(screen.getByRole('status')).toHaveTextContent('1 of 3 words')

      await user.click(within(levelFilter()).getByRole('button', { name: /^New/ }))
      expect(shownTerms()).toEqual(['wanderlust'])

      // The level and the tag narrow the list together.
      await user.click(screen.getByRole('button', { name: /#feelings/ }))
      expect(shownTerms()).toEqual(['wanderlust'])
      await user.click(screen.getByRole('button', { name: /#travel/ }))
      expect(shownTerms()).toEqual(['wanderlust'])

      await user.type(screen.getByRole('searchbox'), 'doha')
      expect(screen.getByText('Nothing matches “doha” among new words tagged #travel.'))
      await user.click(screen.getByRole('button', { name: 'Clear filters' }))
      expect(shownTerms()).toHaveLength(3)
      expect(within(levelFilter()).getByRole('button', { name: /^Any level/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.getByTestId('query-string')).toBeEmptyDOMElement()
    })

    it('opens a link such as ?mastery=familiar already filtered', async () => {
      renderAt(`${PAGE}?mastery=familiar`)
      await screen.findByRole('group', { name: /how well/ })
      expect(shownTerms()).toEqual(['layover'])
      expect(within(levelFilter()).getByRole('button', { name: /^Familiar/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    })

    it('says which level left the list empty', async () => {
      renderAt(`${PAGE}?mastery=learning&tag=travel`)
      expect(
        await screen.findByText('No words you are learning are tagged #travel.'),
      ).toBeInTheDocument()
    })

    it('hides the filter and the indicators when the mastery does not load, and shows every word', async () => {
      getMastery.mockRejectedValue(new ApiError(500, 'Something went wrong on our side.'))
      renderAt(`${PAGE}?mastery=mastered`)
      await waitForList()

      expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
      expect(screen.getByRole('status')).toHaveTextContent('3 words, newest first')
      expect(screen.queryByRole('group', { name: /how well/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('img', { name: /due|reviewed/ })).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  describe('adding a word', () => {
    const dialog = () => screen.getByRole('dialog', { name: 'New word' })

    it('opens the form in a pop-up from the New word button', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS)
      renderAt(PAGE)
      await screen.findAllByRole('heading', { level: 2 })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'New word' }))

      expect(dialog()).toBeInTheDocument()
      expect(within(dialog()).getByLabelText(/word or phrase/i)).toHaveFocus()
    })

    it('opens the same pop-up from the empty topic', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue([])
      renderAt(PAGE)

      await user.click(await screen.findByRole('button', { name: 'New word' }))

      expect(dialog()).toBeInTheDocument()
    })

    it('saves the word, closes the pop-up and shows the word in the list', async () => {
      const user = userEvent.setup()
      const giddy: Word = {
        id: 'w-new',
        term: 'giddy',
        meaning: 'Dizzy with happiness.',
        example: null,
        tags: [],
        topicId: 't1',
        createdAt: '2026-03-06T10:00:00.000Z',
      }
      listWords.mockResolvedValueOnce(WORDS).mockResolvedValue([giddy, ...WORDS])
      createWord.mockResolvedValue(giddy)
      renderAt(PAGE)
      await screen.findAllByRole('heading', { level: 2 })

      await user.click(screen.getByRole('button', { name: 'New word' }))
      await user.type(within(dialog()).getByLabelText(/word or phrase/i), 'giddy')
      await user.type(within(dialog()).getByLabelText(/^meaning/i), 'Dizzy with happiness.')
      await user.click(within(dialog()).getByRole('button', { name: 'Save word' }))

      expect(createWord).toHaveBeenCalledWith({
        term: 'giddy',
        meaning: 'Dizzy with happiness.',
        example: null,
        tags: [],
        // The pop-up starts on the topic it was opened from.
        topicId: 't1',
      })
      expect(await screen.findByRole('heading', { level: 2, name: 'giddy' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      // The page has only the one pop-up, the app's.
      expect(document.querySelectorAll('form[aria-label="New word"]')).toHaveLength(1)

      // The next word starts on a blank sheet.
      await user.click(screen.getByRole('button', { name: 'New word' }))
      expect(within(dialog()).getByLabelText(/word or phrase/i)).toHaveValue('')
    })

    it('loads the new word into the list in place, without a loading screen', async () => {
      const user = userEvent.setup()
      const giddy: Word = { ...WORDS[1]!, id: 'w-new', term: 'giddy', createdAt: '2026-03-06' }
      createWord.mockResolvedValue(giddy)
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'New word' }))
      await user.type(within(dialog()).getByLabelText(/word or phrase/i), 'giddy')
      await user.type(within(dialog()).getByLabelText(/^meaning/i), 'Dizzy with happiness.')
      // From here on the words take a while to come.
      let answer = (_words: Word[]) => {}
      listWords.mockReturnValue(new Promise((resolve) => (answer = resolve)))
      const calls = listWords.mock.calls.length
      await user.click(within(dialog()).getByRole('button', { name: 'Save word' }))
      await vi.waitFor(() => expect(listWords.mock.calls.length).toBe(calls + 1))

      // While the list loads again the old one stays, with no loading screen.
      expect(shownTerms()).toEqual(['layover', 'Giddy', 'wanderlust'])
      expect(screen.queryByText('Loading the topic…')).not.toBeInTheDocument()

      answer([giddy, ...WORDS])
      expect(await screen.findByRole('heading', { level: 2, name: 'giddy' })).toBeInTheDocument()
    })

    it('keeps what was typed when the pop-up is closed without saving', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS)
      renderAt(PAGE)
      await screen.findAllByRole('heading', { level: 2 })

      await user.click(screen.getByRole('button', { name: 'New word' }))
      await user.type(within(dialog()).getByLabelText(/word or phrase/i), 'half a wor')
      await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(createWord).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'New word' }))
      expect(within(dialog()).getByLabelText(/word or phrase/i)).toHaveValue('half a wor')

      await user.click(within(dialog()).getByRole('button', { name: 'Close' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  describe('sharing in the library', () => {
    /** TRIPS as the server holds it once it is shared. */
    const SHARED: Topic = {
      ...TRIPS,
      description: 'Words for the road.',
      sharedBy: 'Sang',
      publishedAt: '2026-03-06T10:00:00.000Z',
    }
    const shareDialog = () => screen.getByRole('dialog', { name: /library/i })

    it('shares the topic with a description and a name', async () => {
      const user = userEvent.setup()
      shareTopic.mockResolvedValue(SHARED)
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'Share to library' }))
      expect(shareDialog()).toHaveTextContent(
        'Anyone will be able to read “Trips” and its 3 words.',
      )
      await user.type(
        within(shareDialog()).getByLabelText(/about this topic/i),
        ' Words for the road. ',
      )
      await user.type(within(shareDialog()).getByLabelText(/your name/i), 'Sang')
      // The page shows the shared topic once it has loaded again.
      listTopics.mockResolvedValue([SHARED, WORK])
      await user.click(within(shareDialog()).getByRole('button', { name: 'Share topic' }))

      expect(shareTopic).toHaveBeenCalledWith('t1', {
        description: 'Words for the road.',
        sharedBy: 'Sang',
      })
      expect(await screen.findByRole('button', { name: 'In the library' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Share to library' })).not.toBeInTheDocument()
    })

    it('sends null for a description and a name left empty', async () => {
      const user = userEvent.setup()
      shareTopic.mockResolvedValue({ ...SHARED, description: null, sharedBy: null })
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'Share to library' }))
      await user.click(within(shareDialog()).getByRole('button', { name: 'Share topic' }))

      expect(shareTopic).toHaveBeenCalledWith('t1', { description: null, sharedBy: null })
    })

    it('does not send a description that is too long', async () => {
      const user = userEvent.setup()
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'Share to library' }))
      const about = within(shareDialog()).getByLabelText(/about this topic/i)
      await user.click(about)
      await user.paste('a'.repeat(201))
      await user.click(within(shareDialog()).getByRole('button', { name: 'Share topic' }))

      expect(shareTopic).not.toHaveBeenCalled()
      expect(about).toBeInvalid()
      expect(shareDialog()).toHaveTextContent('Keep it to 200 characters or fewer.')
    })

    it('shows why sharing failed and keeps the pop-up open', async () => {
      const user = userEvent.setup()
      shareTopic.mockRejectedValue(new ApiError(400, 'Add a word to this topic before sharing it.'))
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'Share to library' }))
      await user.click(within(shareDialog()).getByRole('button', { name: 'Share topic' }))

      expect(await within(shareDialog()).findByRole('alert')).toHaveTextContent(
        'Add a word to this topic before sharing it.',
      )
      expect(within(shareDialog()).getByRole('button', { name: 'Share topic' })).toBeEnabled()
    })

    it('does not offer to share a topic without words, or the unsorted words', async () => {
      renderAt('/app/topics/t2')
      await screen.findByRole('heading', { level: 1, name: 'Work' })
      expect(screen.queryByRole('button', { name: 'Share to library' })).not.toBeInTheDocument()
    })

    it('changes the details of a shared topic, starting from the current ones', async () => {
      const user = userEvent.setup()
      listTopics.mockResolvedValue([SHARED, WORK])
      shareTopic.mockResolvedValue({ ...SHARED, sharedBy: 'Sang T.' })
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'In the library' }))
      expect(within(shareDialog()).getByLabelText(/about this topic/i)).toHaveValue(
        'Words for the road.',
      )
      expect(
        within(shareDialog()).getByRole('link', { name: 'See it in the library' }),
      ).toHaveAttribute('href', '/app/library/t1')
      await user.type(within(shareDialog()).getByLabelText(/your name/i), ' T.')
      await user.click(within(shareDialog()).getByRole('button', { name: 'Save changes' }))

      expect(shareTopic).toHaveBeenCalledWith('t1', {
        description: 'Words for the road.',
        sharedBy: 'Sang T.',
      })
    })

    it('stops sharing', async () => {
      const user = userEvent.setup()
      listTopics.mockResolvedValue([SHARED, WORK])
      unshareTopic.mockResolvedValue({ ...SHARED, publishedAt: null })
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'In the library' }))
      listTopics.mockResolvedValue([{ ...SHARED, publishedAt: null }, WORK])
      await user.click(within(shareDialog()).getByRole('button', { name: 'Stop sharing' }))

      expect(unshareTopic).toHaveBeenCalledWith('t1')
      expect(await screen.findByRole('button', { name: 'Share to library' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('says that deleting a shared topic takes it out of the library', async () => {
      const user = userEvent.setup()
      listTopics.mockResolvedValue([SHARED, WORK])
      renderAt(PAGE)
      await waitForList()

      await user.click(screen.getByRole('button', { name: 'Delete' }))

      expect(screen.getByRole('group', { name: 'Delete this topic?' })).toHaveTextContent(
        'The topic will leave the library.',
      )
    })
  })
})
