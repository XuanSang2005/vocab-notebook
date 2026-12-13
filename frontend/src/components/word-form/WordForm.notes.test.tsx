import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { WordForm } from './WordForm.tsx'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }
})

const createWord = vi.mocked(wordsApi.create)
const updateWord = vi.mocked(wordsApi.update)

const LUCKY: Word = {
  id: 'w-1',
  term: 'lucky',
  meaning: 'having good luck',
  example: null,
  ipa: null,
  partOfSpeech: null,
  notes: 'Rhymes with "ducky".\nFrom a song.',
  tags: [],
  topicId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
}

function renderForm(props: Partial<Parameters<typeof WordForm>[0]> = {}) {
  render(
    <MemoryRouter>
      <WordForm onSaved={() => {}} onCancel={() => {}} {...props} />
    </MemoryRouter>,
  )
}

const notes = () => screen.getByLabelText(/^notes/i)
const queryNotes = () => screen.queryByLabelText(/^notes/i)

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(wordsApi.list).mockResolvedValue([])
  createWord.mockResolvedValue(LUCKY)
  updateWord.mockResolvedValue(LUCKY)
})

describe('WordForm, notes', () => {
  it('keeps the notes behind "Add notes" in the pop-up, and opens them on a click', async () => {
    const user = userEvent.setup()
    renderForm({ compact: true })
    expect(queryNotes()).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add notes/i }))

    expect(notes()).toHaveFocus()
    expect(notes().tagName).toBe('TEXTAREA')
  })

  it('shows the notes at once in the pop-up when the word has some', () => {
    renderForm({ compact: true, word: LUCKY })

    expect(notes()).toHaveValue(LUCKY.notes)
    expect(screen.queryByRole('button', { name: /add notes/i })).not.toBeInTheDocument()
  })

  it('always shows the notes on the full sheet', () => {
    renderForm()

    expect(notes()).toHaveValue('')
  })

  it('sends notes over several lines, trimmed at the ends', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(screen.getByLabelText(/word or phrase/i), 'lucky')
    await user.type(screen.getByLabelText(/^meaning/i), 'having good luck')
    await user.type(notes(), '  Rhymes with ducky.{Enter}From a song.  ')

    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(createWord).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Rhymes with ducky.\nFrom a song.' }),
    )
  })

  it('leaves the notes out of a new word when they are empty', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(screen.getByLabelText(/word or phrase/i), 'lucky')
    await user.type(screen.getByLabelText(/^meaning/i), 'having good luck')

    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(createWord).toHaveBeenCalledOnce()
    expect(createWord.mock.calls[0][0]).not.toHaveProperty('notes')
  })

  it('removes the notes of a word when they are cleared', async () => {
    const user = userEvent.setup()
    renderForm({ word: LUCKY })

    await user.clear(notes())
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateWord).toHaveBeenCalledWith(LUCKY.id, expect.objectContaining({ notes: null }))
  })

  it('does not save notes that are too long, and says why', async () => {
    const user = userEvent.setup()
    renderForm({ word: { ...LUCKY, notes: null } })

    await user.click(notes())
    await user.paste('a'.repeat(1001))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(updateWord).not.toHaveBeenCalled()
    expect(notes()).toHaveFocus()
    expect(notes()).toHaveAccessibleDescription(/1000 characters or fewer/)
  })
})
