import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { wordsApi } from '../api/words.ts'
import type { Topic } from '../types/topic.ts'
import type { Word, WordInput } from '../types/word.ts'
import { NewWordDialog } from './NewWordDialog.tsx'

vi.mock('../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn() } }
})

const listWords = vi.mocked(wordsApi.list)
const createWord = vi.mocked(wordsApi.create)

const topic = (id: string, name: string): Topic => ({
  id,
  name,
  color: 'sky',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 0,
  createdAt: '2026-01-01T10:00:00.000Z',
})
const TOPICS = [topic('t1', 'Trips'), topic('t2', 'Work')]

/** What the API sends back for a created word. */
const savedWord = (input: WordInput, id: string): Word => ({
  id,
  ...input,
  createdAt: '2026-12-13T10:00:00.000Z',
})

function renderDialog() {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  render(
    <MemoryRouter>
      <NewWordDialog open onClose={onClose} onSaved={onSaved} topics={TOPICS} topicId="t1" />
    </MemoryRouter>,
  )
  const dialog = within(screen.getByRole('dialog', { name: 'New word' }))
  return {
    onClose,
    onSaved,
    dialog,
    term: () => dialog.getByLabelText(/word or phrase/i),
    meaning: () => dialog.getByLabelText(/^meaning/i),
    example: () => dialog.getByLabelText(/^example/i),
    topicField: () => dialog.getByLabelText(/^topic/i),
    tagInput: () => dialog.getByRole('textbox', { name: /tags/i }),
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  listWords.mockResolvedValue([])
  let count = 0
  createWord.mockImplementation(async (input) => savedWord(input, `new-${++count}`))
})

describe('NewWordDialog: Save & add another', () => {
  it('saves, stays open with a clean form, and keeps the topic and the tags', async () => {
    const user = userEvent.setup()
    const form = renderDialog()

    await user.selectOptions(form.topicField(), 't2')
    await user.type(form.term(), 'apple')
    await user.type(form.meaning(), 'A round fruit.')
    await user.type(form.example(), 'An apple a day.')
    await user.type(form.tagInput(), 'food,')
    await user.click(form.dialog.getByRole('button', { name: 'Save & add another' }))

    expect(createWord).toHaveBeenCalledWith({
      term: 'apple',
      meaning: 'A round fruit.',
      example: 'An apple a day.',
      tags: ['food'],
      topicId: 't2',
    })
    expect(await form.dialog.findByText('Saved “apple”')).toBeInTheDocument()

    // Still open, ready for the next word.
    expect(screen.getByRole('dialog', { name: 'New word' })).toBeInTheDocument()
    expect(form.onClose).not.toHaveBeenCalled()
    expect(form.onSaved).toHaveBeenCalledTimes(1)
    expect(form.term()).toHaveValue('')
    expect(form.meaning()).toHaveValue('')
    expect(form.example()).toHaveValue('')
    expect(form.term()).toHaveFocus()
    // No "write the word" complaints on the clean form.
    expect(form.dialog.queryByText(/write the word/i)).not.toBeInTheDocument()

    // What the next words have in common stays.
    expect(form.topicField()).toHaveValue('t2')
    expect(form.dialog.getByRole('button', { name: 'Remove tag food' })).toBeInTheDocument()

    // The next word goes to the same topic, with the same tags.
    await user.type(form.term(), 'pear')
    await user.type(form.meaning(), 'A sweet fruit.')
    await user.click(form.dialog.getByRole('button', { name: 'Save & add another' }))
    expect(createWord).toHaveBeenLastCalledWith({
      term: 'pear',
      meaning: 'A sweet fruit.',
      example: null,
      tags: ['food'],
      topicId: 't2',
    })
    expect(await form.dialog.findByText('Saved “pear”')).toBeInTheDocument()
    expect(form.onSaved).toHaveBeenCalledTimes(2)
  })

  it('does the same with Shift + Ctrl + Enter', async () => {
    const user = userEvent.setup()
    const form = renderDialog()

    await user.type(form.term(), 'apple')
    await user.type(form.meaning(), 'A round fruit.')
    await user.keyboard('{Shift>}{Control>}{Enter}{/Control}{/Shift}')

    expect(await form.dialog.findByText('Saved “apple”')).toBeInTheDocument()
    expect(form.term()).toHaveValue('')
    expect(form.onClose).not.toHaveBeenCalled()
  })

  it('still closes after a plain "Save word"', async () => {
    const user = userEvent.setup()
    const form = renderDialog()

    await user.type(form.term(), 'apple')
    await user.type(form.meaning(), 'A round fruit.')
    await user.click(form.dialog.getByRole('button', { name: 'Save word' }))

    await vi.waitFor(() => expect(form.onClose).toHaveBeenCalledTimes(1))
    expect(form.onSaved).toHaveBeenCalledTimes(1)
  })

  it('does not save or clear anything while the form is not valid', async () => {
    const user = userEvent.setup()
    const form = renderDialog()

    await user.type(form.term(), 'apple')
    await user.click(form.dialog.getByRole('button', { name: 'Save & add another' }))

    expect(createWord).not.toHaveBeenCalled()
    expect(form.term()).toHaveValue('apple')
    expect(form.meaning()).toHaveFocus()
  })
})

describe('NewWordDialog: starting filled in', () => {
  it('starts with the values it is given, then gives the next word a blank sheet', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <NewWordDialog
          open
          onClose={vi.fn()}
          onSaved={vi.fn()}
          topics={TOPICS}
          initial={{ term: 'petrichor', example: 'The street smelled of petrichor.' }}
        />
      </MemoryRouter>,
    )
    const dialog = within(screen.getByRole('dialog', { name: 'New word' }))
    const meaning = dialog.getByLabelText(/^meaning/i)

    expect(dialog.getByLabelText(/word or phrase/i)).toHaveValue('petrichor')
    expect(dialog.getByLabelText(/^example/i)).toHaveValue('The street smelled of petrichor.')
    // The word is written already: the meaning is next.
    expect(meaning).toHaveFocus()

    await user.type(meaning, 'The smell of rain on dry earth.')
    await user.click(dialog.getByRole('button', { name: 'Save & add another' }))

    expect(await dialog.findByText('Saved “petrichor”')).toBeInTheDocument()
    expect(dialog.getByLabelText(/word or phrase/i)).toHaveValue('')
    expect(dialog.getByLabelText(/^example/i)).toHaveValue('')
  })
})
