import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { topicsApi } from '../../api/topics.ts'
import { wordsApi } from '../../api/words.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { HomePage } from './HomePage.tsx'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn() } }
})
vi.mock('../../api/topics.ts', () => ({
  topicsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}))

// The "Due today" panel has its own tests (DueToday.test.tsx): here it stays loading.
vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { summary: () => new Promise(() => {}) } }))
// So does the "Today's goal" panel (GoalPanel.test.tsx).
vi.mock('../../api/progress.ts', () => ({ progressApi: { get: () => new Promise(() => {}) } }))

const listWords = vi.mocked(wordsApi.list)
const listTopics = vi.mocked(topicsApi.list)
const createTopic = vi.mocked(topicsApi.create)

const topic = (id: string, name: string, color: Topic['color'], wordCount: number): Topic => ({
  id,
  name,
  color,
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount,
  createdAt: '2026-01-01T10:00:00.000Z',
})
const word = (id: string, term: string, topicId: string | null): Word => ({
  id,
  term,
  meaning: `What ${term} means.`,
  example: null,
  tags: [],
  topicId,
  createdAt: '2026-03-01T10:00:00.000Z',
})

const TRAVEL = topic('t1', 'Travel', 'sky', 2)
const WORK = topic('t2', 'Work', 'mint', 1)
/** Newest first, the way the API returns them. */
const WORDS = [
  word('w4', 'layover', 't1'),
  word('w3', 'deadline', 't2'),
  word('w2', 'wanderlust', 't1'),
  word('w1', 'giddy', null),
]

function renderHome(path = '/app') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <HomePage />
    </MemoryRouter>,
  )
}

const card = (name: RegExp) => screen.getByRole('link', { name })

beforeEach(() => {
  vi.restoreAllMocks()
  vi.resetAllMocks()
  listWords.mockResolvedValue(WORDS)
  listTopics.mockResolvedValue([TRAVEL, WORK])
})

describe('HomePage', () => {
  it('shows each topic as a card with its size and newest words', async () => {
    renderHome()

    expect(screen.getByRole('status')).toHaveTextContent('Loading your notebook…')
    expect(await screen.findByRole('heading', { level: 2, name: 'Travel' })).toBeInTheDocument()

    expect(screen.getByRole('status')).toHaveTextContent('2 topics · 4 words')
    expect(card(/^Travel/)).toHaveAttribute('href', '/app/topics/t1')
    expect(card(/^Travel/)).toHaveTextContent('2 words')
    expect(card(/^Travel/)).toHaveTextContent('layover · wanderlust')
    expect(card(/^Work/)).toHaveAttribute('href', '/app/topics/t2')
    expect(card(/^Work/)).toHaveTextContent('1 word')
  })

  it('gathers the words without a topic on an "Unsorted" card', async () => {
    renderHome()
    await screen.findByRole('heading', { level: 2, name: 'Travel' })

    expect(card(/^Unsorted/)).toHaveAttribute('href', '/app/topics/unsorted')
    expect(card(/^Unsorted/)).toHaveTextContent('giddy')
  })

  it('has no "Unsorted" card when every word has a topic', async () => {
    listWords.mockResolvedValue(WORDS.filter((w) => w.topicId !== null))
    renderHome()
    await screen.findByRole('heading', { level: 2, name: 'Travel' })

    expect(screen.queryByRole('link', { name: /^Unsorted/ })).not.toBeInTheDocument()
  })

  it('invites the first topic when the notebook is empty', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue([])
    listTopics.mockResolvedValue([])
    renderHome()

    await user.click(await screen.findByRole('button', { name: 'Create your first topic' }))

    expect(screen.getByRole('dialog', { name: 'New topic' })).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('searches every topic at once and says which topic each word is in', async () => {
    const user = userEvent.setup()
    renderHome()
    await screen.findByRole('heading', { level: 2, name: 'Travel' })

    await user.type(screen.getByRole('searchbox'), 'd')

    expect(screen.getByRole('status')).toHaveTextContent('3 words match “d”')
    // Each row's link is its term; the topic is written in the row above it.
    const row = (name: RegExp) => card(name).closest('li')
    expect(row(/deadline/)).toHaveTextContent('Work')
    expect(row(/wanderlust/)).toHaveTextContent('Travel')
    expect(row(/giddy/)).toHaveTextContent('Unsorted')
    expect(screen.queryByRole('link', { name: /layover/ })).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByRole('heading', { name: 'No words match' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show all topics' }))
    expect(card(/^Travel/)).toBeInTheDocument()
  })

  it('shows the error and loads again after "Try again"', async () => {
    const user = userEvent.setup()
    listTopics.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderHome()

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Travel' })).toBeInTheDocument()
  })

  describe('creating a topic', () => {
    const dialog = () => screen.getByRole('dialog', { name: 'New topic' })

    it('creates it with a name and a colour, then shows it on the shelf', async () => {
      const user = userEvent.setup()
      const food = topic('t3', 'Food', 'butter', 0)
      createTopic.mockResolvedValue(food)
      listTopics.mockResolvedValueOnce([TRAVEL, WORK]).mockResolvedValue([food, TRAVEL, WORK])
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      await user.click(screen.getByRole('button', { name: 'New topic' }))
      expect(within(dialog()).getByLabelText('Name')).toHaveFocus()
      await user.type(within(dialog()).getByLabelText('Name'), '  Food ')
      await user.click(within(dialog()).getByRole('radio', { name: 'butter' }))
      await user.click(within(dialog()).getByRole('button', { name: 'Create topic' }))

      expect(createTopic).toHaveBeenCalledWith({ name: 'Food', color: 'butter' })
      expect(await screen.findByRole('heading', { level: 2, name: 'Food' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('asks for a name before saving', async () => {
      const user = userEvent.setup()
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      await user.click(screen.getByRole('button', { name: 'New topic' }))
      await user.click(within(dialog()).getByRole('button', { name: 'Create topic' }))

      expect(within(dialog()).getByLabelText('Name')).toHaveAccessibleDescription(
        'Give the topic a name.',
      )
      expect(createTopic).not.toHaveBeenCalled()
    })

    it('shows why the server refused, such as a name already in use', async () => {
      const user = userEvent.setup()
      createTopic.mockRejectedValue(new ApiError(409, 'You already have a topic called “Travel”.'))
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      await user.click(screen.getByRole('button', { name: 'New topic' }))
      await user.type(within(dialog()).getByLabelText('Name'), 'travel')
      await user.click(within(dialog()).getByRole('button', { name: 'Create topic' }))

      expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
        'You already have a topic called “Travel”.',
      )
      expect(within(dialog()).getByLabelText('Name')).toHaveValue('travel')
    })
  })

  it('adds words from inside a topic, not from the shelf', async () => {
    renderHome()
    await screen.findByRole('heading', { level: 2, name: 'Travel' })

    expect(screen.queryByRole('button', { name: 'New word' })).not.toBeInTheDocument()
    // One way to make a topic: the tile that ends the shelf.
    expect(screen.getAllByRole('button', { name: 'New topic' })).toHaveLength(1)
  })

  describe('the practice column', () => {
    const practice = () => within(screen.getByRole('complementary', { name: 'Practice' }))

    it('quizzes one word at a time and shows its meaning on request', async () => {
      const user = userEvent.setup()
      // The card picks its word at random; pin the choice to the first word in the list.
      vi.spyOn(Math, 'random').mockReturnValue(0)
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      expect(practice().getByRole('heading', { name: 'do you remember?' })).toBeInTheDocument()
      const recall = within(practice().getByRole('region', { name: 'do you remember?' }))
      expect(recall.getByText('layover')).toBeInTheDocument()
      expect(recall.queryByText('What layover means.')).not.toBeInTheDocument()

      await user.click(recall.getByRole('button', { name: 'Show meaning' }))
      expect(recall.getByText('What layover means.')).toBeInTheDocument()

      // Another word hides the meaning again and never repeats the same word.
      await user.click(recall.getByRole('button', { name: 'Another word' }))
      expect(recall.queryByText('layover')).not.toBeInTheDocument()
      expect(recall.getByRole('button', { name: 'Show meaning' })).toBeInTheDocument()
    })

    it('lists the newest words with their topic, each a link to the word', async () => {
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      const recent = within(practice().getByRole('region', { name: 'Recently added' }))
      const links = recent.getAllByRole('link')
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        '/app/words/w4',
        '/app/words/w3',
        '/app/words/w2',
        '/app/words/w1',
      ])
      expect(links[0]).toHaveTextContent('layover')
      expect(links[0]).toHaveTextContent('Travel')
      expect(links[3]).toHaveTextContent('Unsorted')
    })

    it('makes way for search results', async () => {
      const user = userEvent.setup()
      renderHome()
      await screen.findByRole('heading', { level: 2, name: 'Travel' })

      await user.type(screen.getByRole('searchbox'), 'lay')

      expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    })
  })
})
