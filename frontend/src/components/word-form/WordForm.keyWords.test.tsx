import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkWord, fillWord } from '../../api/agent.ts'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { WordForm } from './WordForm.tsx'

// The helper is switched on, with fake calls. Proof-reading finds nothing, so saves go through.
vi.mock('../../api/agent.ts', () => ({
  AGENT_CONNECTED: true,
  askAgent: vi.fn(),
  checkWord: vi.fn(),
  fillWord: vi.fn(),
}))
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }
})

const create = vi.mocked(wordsApi.create)
const update = vi.mocked(wordsApi.update)

const MEET: Word = {
  id: 'w-1',
  term: 'meet hygiene standards',
  meaning: 'đạt tiêu chuẩn vệ sinh',
  example: null,
  ipa: null,
  partOfSpeech: 'phrase',
  focus: 'meet',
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

const term = () => screen.getByLabelText(/word or phrase/i)
const keyWords = () => screen.getByLabelText(/^key words/i)

beforeEach(() => {
  vi.mocked(checkWord).mockReset().mockResolvedValue([])
  vi.mocked(wordsApi.list).mockReset().mockResolvedValue([])
  vi.mocked(fillWord).mockReset()
  create.mockReset().mockResolvedValue(MEET)
  update.mockReset().mockResolvedValue(MEET)
})

describe('WordForm, key words', () => {
  it('asks for key words only once the term is a phrase, saying what they are for', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(screen.queryByLabelText(/^key words/i)).not.toBeInTheDocument()

    await user.type(term(), 'meet hygiene standards')

    expect(keyWords()).toHaveAccessibleDescription(/review gaps ask only for it/i)
  })

  it('saves the key words as the term writes them', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(term(), 'meet hygiene standards')
    await user.type(keyWords(), ' Meet ')
    await user.type(screen.getByLabelText(/^meaning/i), 'đạt tiêu chuẩn vệ sinh')

    await user.click(screen.getByRole('button', { name: 'Save word' }))

    await vi.waitFor(() => expect(create).toHaveBeenCalled())
    expect(create.mock.calls[0]![0]).toMatchObject({ focus: 'meet' })
  })

  it('will not save key words that are not words of the phrase', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.type(term(), 'meet hygiene standards')
    await user.type(keyWords(), 'reach')
    await user.type(screen.getByLabelText(/^meaning/i), 'đạt tiêu chuẩn vệ sinh')

    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(await screen.findByText(/one to three words of the phrase/i)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
    expect(keyWords()).toHaveFocus()
  })

  it('sends no key words when they are unchanged', async () => {
    const user = userEvent.setup()
    renderForm({ word: MEET })
    expect(keyWords()).toHaveValue('meet')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0]![1]).not.toHaveProperty('focus')
  })

  it('takes the key words Penny suggests when the field is empty', async () => {
    const user = userEvent.setup()
    vi.mocked(fillWord).mockResolvedValue({
      meaningVi: 'đạt tiêu chuẩn vệ sinh',
      example: 'The café failed to meet hygiene standards.',
      ipa: '',
      partOfSpeech: 'phrase',
      focus: 'meet',
    })
    renderForm({ compact: true })
    await user.type(term(), 'meet hygiene standards')

    await user.click(screen.getByRole('button', { name: /fill with penny/i }))

    await vi.waitFor(() => expect(keyWords()).toHaveValue('meet'))
    expect(keyWords()).toHaveAccessibleDescription(/filled in by penny/i)
  })
})
