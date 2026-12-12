import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { ExportDialog, type ExportScope } from './ExportDialog.tsx'
import { downloadText } from './exportFiles.ts'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...real, wordsApi: { list: vi.fn() } }
})
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))
vi.mock('./exportFiles.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('./exportFiles.ts')>()
  return { ...real, downloadText: vi.fn() }
})

const download = vi.mocked(downloadText)

const FOOD: Topic = {
  id: 't-food',
  name: 'Food & Drink',
  color: 'peach',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const word = (term: string, topicId: string | null): Word => ({
  id: term,
  term,
  meaning: `the meaning of ${term}`,
  example: null,
  tags: [],
  topicId,
  createdAt: '2026-01-01T00:00:00.000Z',
})

function renderDialog(scope: ExportScope) {
  render(<ExportDialog open onClose={() => {}} scope={scope} />)
}

/** The file name, text and type of the last download. */
const lastDownload = () => download.mock.calls.at(-1)!

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(wordsApi.list).mockResolvedValue([word('menu', FOOD.id), word('hello', null)])
  vi.mocked(topicsApi.list).mockResolvedValue([FOOD])
})

describe('ExportDialog', () => {
  it('downloads a topic’s words for Anki, in a deck named after the topic', async () => {
    const user = userEvent.setup()
    renderDialog({ topicId: FOOD.id })

    expect(await screen.findByText('1 word from Food & Drink.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download for Anki' }))

    const [fileName, text, type] = lastDownload()
    expect(fileName).toBe('food-drink-anki.txt')
    expect(type).toBe('text/plain')
    expect(text).toContain('#deck:Food & Drink\n')
    expect(text).toContain('menu\tthe meaning of menu\t')
    expect(text).not.toContain('hello')
  })

  it('downloads a topic’s words as CSV', async () => {
    const user = userEvent.setup()
    renderDialog({ topicId: FOOD.id })

    await user.click(await screen.findByRole('button', { name: 'Download CSV' }))

    const [fileName, text, type] = lastDownload()
    expect(fileName).toBe('food-drink.csv')
    expect(type).toBe('text/csv')
    expect(text).toContain('menu,the meaning of menu')
  })

  it('exports the words without a topic as "Unsorted"', async () => {
    const user = userEvent.setup()
    renderDialog({ topicId: null })

    await user.click(await screen.findByRole('button', { name: 'Download for Anki' }))

    expect(lastDownload()[0]).toBe('unsorted-anki.txt')
    expect(lastDownload()[1]).toContain('#deck:Unsorted\n')
  })

  it('exports every word with a deck for each topic inside the notebook’s deck', async () => {
    const user = userEvent.setup()
    renderDialog('all')

    expect(await screen.findByText('2 words from your whole notebook.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Download for Anki' }))

    const [fileName, text] = lastDownload()
    expect(fileName).toBe('vocab-notebook-anki.txt')
    expect(text).toContain('\tVocab Notebook::Food & Drink\n')
    expect(text).toContain('hello\tthe meaning of hello\t\tVocab Notebook\n')
  })

  it('offers nothing to download when there are no words', async () => {
    vi.mocked(wordsApi.list).mockResolvedValue([])
    renderDialog('all')

    expect(await screen.findByText('There are no words to export yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download for Anki' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled()
  })

  it('says so when the words cannot be loaded, and tries again', async () => {
    const user = userEvent.setup()
    vi.mocked(wordsApi.list).mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderDialog('all')

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('2 words from your whole notebook.')).toBeInTheDocument()
  })
})
