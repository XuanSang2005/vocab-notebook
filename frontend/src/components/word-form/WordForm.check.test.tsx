import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkWord, type WordIssue } from '../../api/agent.ts'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { WordForm } from './WordForm.tsx'

// In these tests the helper is switched on, with a fake `checkWord`.
vi.mock('../../api/agent.ts', () => ({
  AGENT_CONNECTED: true,
  askAgent: vi.fn(),
  checkWord: vi.fn(),
}))
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { create: vi.fn(), update: vi.fn() } }
})

const check = vi.mocked(checkWord)
const create = vi.mocked(wordsApi.create)
const update = vi.mocked(wordsApi.update)

const saved: Word = {
  id: 'w-1',
  term: 'have a huge impact on',
  meaning: 'change something a lot',
  example: 'AI has a huge impact on jobs.',
  tags: [],
  topicId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
}

const MEANING_FIX: WordIssue = {
  field: 'meaning',
  suggestion: 'change something a lot',
  note: '"a lot" is two words.',
}
const EXAMPLE_FIX: WordIssue = {
  field: 'example',
  suggestion: 'AI has a huge impact on jobs.',
  note: '"hug" should be "huge".',
}

function renderForm(word?: Word) {
  const onSaved = vi.fn()
  render(
    <MemoryRouter>
      <WordForm word={word} onSaved={onSaved} onCancel={() => {}} compact />
    </MemoryRouter>,
  )
  return { onSaved }
}

const term = () => screen.getByLabelText(/word or phrase/i)
const meaning = () => screen.getByLabelText(/^meaning/i)
const example = () => screen.getByLabelText(/^example/i)
const saveButton = () =>
  screen.getByRole('button', { name: /save word|save changes|checking|saving|kept/i })
const suggestions = () => within(screen.getByRole('region', { name: 'Penny spotted something' }))

/** Types a word with two slips in it. */
async function typeWordWithSlips(user: ReturnType<typeof userEvent.setup>) {
  await user.type(term(), 'have a huge impact on')
  await user.type(meaning(), 'change something alot')
  await user.type(example(), 'AI has a hug impact on jobs.')
}

beforeEach(() => {
  check.mockReset()
  create.mockReset()
  update.mockReset()
  create.mockResolvedValue(saved)
  update.mockResolvedValue(saved)
})

describe('WordForm with Penny proof-reading', () => {
  it('saves straight away when Penny finds nothing', async () => {
    const user = userEvent.setup()
    check.mockResolvedValue([])
    renderForm()

    await user.type(term(), 'layover')
    await user.type(meaning(), 'A short stop between flights.')
    await user.click(saveButton())

    expect(check).toHaveBeenCalledWith({
      term: 'layover',
      meaning: 'A short stop between flights.',
      example: null,
    })
    expect(create).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByRole('region', { name: 'Penny spotted something' }),
    ).not.toBeInTheDocument()
  })

  it('says Penny is checking and cannot be sent twice meanwhile', async () => {
    const user = userEvent.setup()
    let finish = (_issues: WordIssue[]) => {}
    check.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    renderForm()

    await user.type(term(), 'layover')
    await user.type(meaning(), 'A stop.')
    await user.click(saveButton())

    expect(saveButton()).toHaveTextContent('Penny is checking…')
    expect(saveButton()).toBeDisabled()
    expect(create).not.toHaveBeenCalled()

    finish([])
    await screen.findByRole('button', { name: 'Kept!' })
    expect(check).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('shows Penny’s corrections instead of saving, and takes the focus there', async () => {
    const user = userEvent.setup()
    check.mockResolvedValue([MEANING_FIX, EXAMPLE_FIX])
    renderForm()
    await typeWordWithSlips(user)

    await user.click(saveButton())

    expect(create).not.toHaveBeenCalled()
    expect(screen.getByRole('region', { name: 'Penny spotted something' })).toHaveFocus()
    expect(suggestions().getByText('change something alot')).toBeInTheDocument()
    expect(suggestions().getByText('change something a lot')).toBeInTheDocument()
    expect(suggestions().getByText('"hug" should be "huge".')).toBeInTheDocument()
    // The form's own save button steps aside: the choices are in Penny's panel.
    expect(screen.queryByRole('button', { name: 'Save word' })).not.toBeInTheDocument()
  })

  it('applies every correction and saves the corrected word', async () => {
    const user = userEvent.setup()
    check.mockResolvedValue([MEANING_FIX, EXAMPLE_FIX])
    renderForm()
    await typeWordWithSlips(user)
    await user.click(saveButton())

    await user.click(suggestions().getByRole('button', { name: 'Apply all and save' }))

    expect(create).toHaveBeenCalledWith({
      term: 'have a huge impact on',
      meaning: 'change something a lot',
      example: 'AI has a huge impact on jobs.',
      tags: [],
      topicId: null,
    })
    expect(meaning()).toHaveValue('change something a lot')
    // The corrected text is not sent to Penny a second time.
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('saves the word as typed when the user prefers it', async () => {
    const user = userEvent.setup()
    check.mockResolvedValue([MEANING_FIX])
    renderForm()
    await typeWordWithSlips(user)
    await user.click(saveButton())

    await user.click(suggestions().getByRole('button', { name: 'Save as it is' }))

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ meaning: 'change something alot' }),
    )
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('takes corrections one at a time; with all taken, Save does not ask Penny again', async () => {
    const user = userEvent.setup()
    check.mockResolvedValue([MEANING_FIX, EXAMPLE_FIX])
    renderForm()
    await typeWordWithSlips(user)
    await user.click(saveButton())

    await user.click(suggestions().getByRole('button', { name: 'Use this for meaning' }))
    expect(meaning()).toHaveValue('change something a lot')
    expect(example()).toHaveValue('AI has a hug impact on jobs.')
    expect(suggestions().queryByText('"a lot" is two words.')).not.toBeInTheDocument()

    await user.click(suggestions().getByRole('button', { name: 'Use this for example' }))
    expect(
      screen.queryByRole('region', { name: 'Penny spotted something' }),
    ).not.toBeInTheDocument()

    await user.click(saveButton())
    expect(check).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ example: 'AI has a huge impact on jobs.' }),
    )
  })

  it('drops the corrections when the user types again, and checks the new text on Save', async () => {
    const user = userEvent.setup()
    check.mockResolvedValueOnce([MEANING_FIX]).mockResolvedValueOnce([])
    renderForm()
    await typeWordWithSlips(user)
    await user.click(saveButton())

    await user.type(meaning(), ' indeed')
    expect(
      screen.queryByRole('region', { name: 'Penny spotted something' }),
    ).not.toBeInTheDocument()

    await user.click(saveButton())
    expect(check).toHaveBeenCalledTimes(2)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ meaning: 'change something alot indeed' }),
    )
  })

  it('saves anyway when Penny cannot be reached', async () => {
    const user = userEvent.setup()
    check.mockRejectedValue(new Error('offline'))
    renderForm()
    await typeWordWithSlips(user)

    await user.click(saveButton())

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ meaning: 'change something alot' }),
    )
    expect(screen.queryByRole('alert')).toBeEmptyDOMElement()
  })

  it('does not proof-read an existing word whose text was not changed', async () => {
    const user = userEvent.setup()
    renderForm(saved)

    await user.type(screen.getByRole('textbox', { name: /tags/i }), 'work{Enter}')
    await user.click(saveButton())

    expect(check).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith('w-1', expect.objectContaining({ tags: ['work'] }))
  })
})
