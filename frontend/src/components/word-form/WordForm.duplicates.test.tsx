import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { findDuplicate } from './duplicates.ts'
import { WordForm } from './WordForm.tsx'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }
})

const listWords = vi.mocked(wordsApi.list)
const createWord = vi.mocked(wordsApi.create)
const updateWord = vi.mocked(wordsApi.update)

const word = (id: string, term: string): Word => ({
  id,
  term,
  meaning: `The meaning of ${term}.`,
  example: null,
  tags: [],
  topicId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
})
const APPLE = word('w-1', 'apple')
const CAFE = word('w-2', 'café')

function renderForm(props: Partial<Parameters<typeof WordForm>[0]> = {}) {
  render(
    <MemoryRouter>
      <WordForm onSaved={() => {}} onCancel={() => {}} compact {...props} />
    </MemoryRouter>,
  )
}

const term = () => screen.getByLabelText(/word or phrase/i)
const meaning = () => screen.getByLabelText(/^meaning/i)
const warning = () => screen.queryByText(/you already have/i)

beforeEach(() => {
  vi.resetAllMocks()
  listWords.mockResolvedValue([APPLE, CAFE])
})

describe('findDuplicate', () => {
  it('matches a term apart from case, spacing and how accents are stored', () => {
    expect(findDuplicate('  APPLE ', [APPLE])).toBe(APPLE)
    // "cafe" + a combining accent is the same text as "café".
    expect(findDuplicate('café', [CAFE])).toBe(CAFE)
    expect(findDuplicate('ice   cream', [word('w-3', 'Ice cream')])?.id).toBe('w-3')
  })

  it('finds nothing for an empty term, another term, or the word itself', () => {
    expect(findDuplicate('', [APPLE])).toBeNull()
    expect(findDuplicate('apples', [APPLE])).toBeNull()
    expect(findDuplicate('apple', [APPLE], APPLE.id)).toBeNull()
  })
})

describe('WordForm: the duplicate warning', () => {
  it('warns about a term that is already in the notebook, with a link to it', async () => {
    const user = userEvent.setup()
    renderForm()

    // Nothing is fetched before anything is typed.
    expect(listWords).not.toHaveBeenCalled()
    await user.type(term(), ' Apple')

    expect(await screen.findByText(/you already have/i)).toHaveTextContent(
      'You already have “apple”',
    )
    expect(screen.getByRole('link', { name: '“apple”' })).toHaveAttribute('href', '/app/words/w-1')
    // The term field points screen readers at the warning.
    expect(term()).toHaveAccessibleDescription('You already have “apple”')
    expect(listWords).toHaveBeenCalledTimes(1)

    // A different term clears it.
    await user.type(term(), 's')
    expect(warning()).not.toBeInTheDocument()
  })

  it('does not stop the word from being saved', async () => {
    const user = userEvent.setup()
    createWord.mockResolvedValue(word('w-9', 'apple'))
    renderForm()

    await user.type(term(), 'apple')
    await screen.findByText(/you already have/i)
    await user.type(meaning(), 'A second meaning.')
    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(createWord).toHaveBeenCalledWith(expect.objectContaining({ term: 'apple' }))
  })

  it('ignores the word being edited, but not another word with its term', async () => {
    const user = userEvent.setup()
    updateWord.mockResolvedValue(APPLE)
    renderForm({ word: APPLE })

    await vi.waitFor(() => expect(listWords).toHaveBeenCalled())
    expect(warning()).not.toBeInTheDocument()

    await user.clear(term())
    await user.type(term(), 'Café')
    expect(await screen.findByText(/you already have/i)).toHaveTextContent('“café”')
    expect(screen.getByRole('link', { name: '“café”' })).toHaveAttribute('href', '/app/words/w-2')
  })

  it('counts the words saved with "Save & add another" too', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue([])
    createWord.mockResolvedValue(word('w-10', 'pear'))
    renderForm({ onSavedAndNext: () => {} })

    await user.type(term(), 'pear')
    await user.type(meaning(), 'A sweet fruit.')
    await user.click(screen.getByRole('button', { name: 'Save & add another' }))
    await screen.findByText('Saved “pear”')

    await user.type(term(), 'Pear')
    expect(await screen.findByText(/you already have/i)).toHaveTextContent('“pear”')
  })

  it('shows no warning when the words cannot be loaded', async () => {
    const user = userEvent.setup()
    listWords.mockRejectedValue(new Error('offline'))
    renderForm()

    await user.type(term(), 'apple')
    await vi.waitFor(() => expect(listWords).toHaveBeenCalled())
    expect(warning()).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeEmptyDOMElement()
  })
})
