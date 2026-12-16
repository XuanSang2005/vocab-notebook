import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { suggestMemoryAid } from '../../api/memoryAid.ts'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { WordDetailPage } from './WordDetailPage.tsx'

// Penny is switched on here; the test setup turns her off everywhere else.
vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: true }))
vi.mock('../../api/memoryAid.ts', () => ({ suggestMemoryAid: vi.fn() }))
vi.mock('../../api/words.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...real, wordsApi: { get: vi.fn(), update: vi.fn(), remove: vi.fn() } }
})
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))

const suggest = vi.mocked(suggestMemoryAid)
const getWord = vi.mocked(wordsApi.get)
const updateWord = vi.mocked(wordsApi.update)

const benevolent: Word = {
  id: 'w1',
  term: 'benevolent',
  meaning: 'nhân từ',
  example: 'A benevolent smile.',
  ipa: null,
  partOfSpeech: 'adjective',
  notes: 'From a novel.',
  tags: ['people'],
  topicId: 't1',
  createdAt: '2026-12-12T12:00:00.000Z',
}

const LINES =
  'Parts: bene- (tốt) + -volent (muốn)\nCollocations: benevolent smile, benevolent ruler'

function renderWordPage() {
  render(
    <MemoryRouter initialEntries={[paths.word('w1')]}>
      <Routes>
        <Route path={paths.word(':id')} element={<WordDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(topicsApi.list).mockResolvedValue([])
  getWord.mockResolvedValue(benevolent)
  suggest.mockResolvedValue({
    mnemonic: 'Bene nghe như "bên em".',
    parts: [
      { part: 'bene-', meaning: 'tốt' },
      { part: '-volent', meaning: 'muốn' },
    ],
    collocations: ['benevolent smile', 'benevolent ruler'],
  })
})

/** Opens the page, asks Penny and unticks the memory trick. */
async function askAndPick() {
  const user = userEvent.setup()
  renderWordPage()
  await user.click(await screen.findByRole('button', { name: 'Suggest a memory aid' }))
  await user.click(await screen.findByRole('checkbox', { name: /^memory/i }))
  return user
}

describe('WordDetailPage: memory aids', () => {
  it('asks Penny with what the word has, saves the chosen lines and shows the new notes', async () => {
    updateWord.mockResolvedValue({ ...benevolent, notes: `From a novel.\n${LINES}` })
    const user = await askAndPick()

    expect(suggest).toHaveBeenCalledWith({
      term: 'benevolent',
      meaning: 'nhân từ',
      partOfSpeech: 'adjective',
      example: 'A benevolent smile.',
    })

    await user.click(screen.getByRole('button', { name: 'Add to notes' }))

    // The word is saved as it is, with the lines added under the notes it had.
    expect(updateWord).toHaveBeenCalledWith('w1', {
      term: 'benevolent',
      meaning: 'nhân từ',
      example: 'A benevolent smile.',
      tags: ['people'],
      topicId: 't1',
      notes: `From a novel.\n${LINES}`,
    })
    expect(await screen.findByText('Added to your notes.')).toBeInTheDocument()
    const notes = screen.getByRole('region', { name: 'Notes' })
    expect(within(notes).getByText(/From a novel\./).textContent).toBe(`From a novel.\n${LINES}`)
  })

  it('keeps the suggestion and the old notes when saving fails', async () => {
    updateWord.mockRejectedValue(new ApiError(0, 'Cannot reach the server.'))
    const user = await askAndPick()

    await user.click(screen.getByRole('button', { name: 'Add to notes' }))

    expect(await screen.findByText('Not saved. Cannot reach the server.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add to notes' })).toBeEnabled()
    expect(
      within(screen.getByRole('region', { name: 'Notes' })).getByText('From a novel.'),
    ).toBeInTheDocument()
  })
})
