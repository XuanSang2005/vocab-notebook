import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkWord } from '../../api/agent.ts'
import { suggestMemoryAid, type MemoryAid } from '../../api/memoryAid.ts'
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
vi.mock('../../api/memoryAid.ts', () => ({ suggestMemoryAid: vi.fn() }))
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }
})

const suggest = vi.mocked(suggestMemoryAid)
const update = vi.mocked(wordsApi.update)

const DECISION_AID: MemoryAid = {
  mnemonic: 'Quyết định thì phải "đề xuất xong".',
  parts: [],
  collocations: ['make a decision', 'a tough decision'],
}

const decision: Word = {
  id: 'w-1',
  term: 'decision',
  meaning: 'sự quyết định',
  example: null,
  partOfSpeech: 'noun',
  notes: 'From the meeting.',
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
const askButton = () => screen.getByRole('button', { name: 'Suggest a memory aid' })

beforeEach(() => {
  vi.mocked(checkWord).mockReset().mockResolvedValue([])
  vi.mocked(wordsApi.list).mockReset().mockResolvedValue([])
  suggest.mockReset().mockResolvedValue(DECISION_AID)
  update.mockReset().mockResolvedValue(decision)
})

describe('WordForm, memory aids', () => {
  it('waits with the notes behind "Add notes" in the pop-up', async () => {
    const user = userEvent.setup()
    renderForm({ compact: true })
    expect(screen.queryByRole('button', { name: /memory aid/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add notes/i }))
    expect(askButton()).toBeDisabled()

    await user.type(screen.getByLabelText(/word or phrase/i), 'decision')
    await user.type(screen.getByLabelText(/^meaning/i), 'sự quyết định')
    await user.click(askButton())

    expect(suggest).toHaveBeenCalledWith({ term: 'decision', meaning: 'sự quyết định' })
    await user.click(await screen.findByRole('button', { name: 'Add to notes' }))
    expect(notes()).toHaveValue(
      'Memory: Quyết định thì phải "đề xuất xong".\nCollocations: make a decision, a tough decision',
    )
  })

  it('adds to the notes on the edit sheet and saves them with the word', async () => {
    const user = userEvent.setup()
    renderForm({ word: decision })

    await user.click(askButton())
    await user.click(await screen.findByRole('checkbox', { name: /^memory/i }))
    await user.click(screen.getByRole('button', { name: 'Add to notes' }))

    expect(notes()).toHaveValue(
      'From the meeting.\nCollocations: make a decision, a tough decision',
    )
    // Nothing is saved until the learner saves the word.
    expect(update).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(update).toHaveBeenCalledWith(
      'w-1',
      expect.objectContaining({
        notes: 'From the meeting.\nCollocations: make a decision, a tough decision',
      }),
    )
  })
})
