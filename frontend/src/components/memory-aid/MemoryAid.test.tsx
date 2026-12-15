import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { suggestMemoryAid, type MemoryAid as Aid } from '../../api/memoryAid.ts'
import { MemoryAid } from './MemoryAid.tsx'

// Whether Penny is set up, switched per test. The test setup turns her off everywhere else.
const agent = vi.hoisted(() => ({ connected: true }))
vi.mock('../../api/agent.ts', () => ({
  get AGENT_CONNECTED() {
    return agent.connected
  },
}))
vi.mock('../../api/memoryAid.ts', () => ({ suggestMemoryAid: vi.fn() }))

const suggest = vi.mocked(suggestMemoryAid)

const DECISION: Aid = {
  mnemonic: 'De-ci-sion: "đề xuất xong" là phải quyết định.',
  parts: [
    { part: 'de-', meaning: 'dứt khoát' },
    { part: '-cis-', meaning: 'cắt' },
    { part: '-ion', meaning: 'danh từ' },
  ],
  collocations: ['make a decision', 'a tough decision'],
}

/** The aid with notes held in state, as a form holds them; `onAdd` sees each new text. */
function Harness({
  term = 'decision',
  initialNotes = '',
  onAdd = () => {},
}: {
  term?: string
  initialNotes?: string
  onAdd?: (notes: string) => void | Promise<unknown>
}) {
  const [notes, setNotes] = useState(initialNotes)
  return (
    <>
      <p data-testid="notes">{notes}</p>
      <MemoryAid
        term={term}
        meaning="sự quyết định"
        partOfSpeech="noun"
        example=""
        notes={notes}
        onAdd={async (next) => {
          await onAdd(next)
          setNotes(next)
        }}
      />
    </>
  )
}

const askButton = () => screen.getByRole('button', { name: /suggest a memory aid|thinking/i })
const addButton = () => screen.getByRole('button', { name: 'Add to notes' })
const notes = () => screen.getByTestId('notes')

beforeEach(() => {
  agent.connected = true
  suggest.mockReset()
})

describe('MemoryAid', () => {
  it('is not shown while Penny is not set up', () => {
    agent.connected = false
    render(<Harness />)
    expect(screen.queryByRole('button', { name: /memory aid/i })).not.toBeInTheDocument()
  })

  it('needs a term first', () => {
    render(<Harness term="  " />)
    expect(askButton()).toBeDisabled()
  })

  it('shows Penny’s suggestion and adds every part to the notes by default', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue(DECISION)
    render(<Harness term=" decision " />)

    await user.click(askButton())

    // What the learner knows tells Penny which sense they mean; empty fields are left out.
    expect(suggest).toHaveBeenCalledWith({
      term: 'decision',
      meaning: 'sự quyết định',
      partOfSpeech: 'noun',
    })
    const memory = await screen.findByRole('checkbox', { name: /memory: de-ci-sion/i })
    const parts = screen.getByRole('checkbox', { name: /parts: de- \(dứt khoát\) \+ -cis-/i })
    const collocations = screen.getByRole('checkbox', { name: /collocations: make a decision/i })
    for (const box of [memory, parts, collocations]) expect(box).toBeChecked()

    await user.click(addButton())

    expect(notes().textContent).toBe(
      [
        'Memory: De-ci-sion: "đề xuất xong" là phải quyết định.',
        'Parts: de- (dứt khoát) + -cis- (cắt) + -ion (danh từ)',
        'Collocations: make a decision, a tough decision',
      ].join('\n'),
    )
    expect(screen.getByText('Added to your notes.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('adds only the ticked parts, under what the learner wrote', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue(DECISION)
    render(<Harness initialNotes="Heard it at work." />)

    await user.click(askButton())
    await user.click(await screen.findByRole('checkbox', { name: /^memory/i }))
    await user.click(screen.getByRole('checkbox', { name: /^parts/i }))
    await user.click(addButton())

    expect(notes().textContent).toBe(
      'Heard it at work.\nCollocations: make a decision, a tough decision',
    )
  })

  it('offers only the parts Penny has, and cannot add nothing', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue({ ...DECISION, parts: [] })
    render(<Harness />)

    await user.click(askButton())
    await screen.findByRole('checkbox', { name: /^memory/i })
    expect(screen.queryByRole('checkbox', { name: /^parts/i })).not.toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)

    for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    expect(addButton()).toBeDisabled()
  })

  it('will not make the notes longer than they may be', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue(DECISION)
    render(<Harness initialNotes={'x'.repeat(900)} />)

    await user.click(askButton())
    await screen.findByRole('checkbox', { name: /^memory/i })

    expect(addButton()).toBeDisabled()
    expect(screen.getByText(/longer than 1000 characters/)).toBeInTheDocument()

    // With only the collocations ticked it fits.
    await user.click(screen.getByRole('checkbox', { name: /^memory/i }))
    await user.click(screen.getByRole('checkbox', { name: /^parts/i }))
    expect(addButton()).toBeEnabled()
  })

  it('can be put away without adding anything', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue(DECISION)
    render(<Harness initialNotes="mine" />)

    await user.click(askButton())
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }))

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(notes().textContent).toBe('mine')
  })

  it('says what went wrong, in Penny’s words', async () => {
    const user = userEvent.setup()
    suggest.mockRejectedValue(new ApiError(422, 'That does not look like an English word.'))
    render(<Harness />)

    await user.click(askButton())

    expect(await screen.findByText('That does not look like an English word.')).toBeInTheDocument()
    expect(askButton()).toHaveTextContent('Suggest a memory aid')
  })

  it('says Penny is not available when the server cannot reach her', async () => {
    const user = userEvent.setup()
    suggest.mockRejectedValue(new ApiError(503, 'Something went wrong on our side.'))
    render(<Harness />)

    await user.click(askButton())

    expect(await screen.findByText(/Penny is not available right now/)).toBeInTheDocument()
  })

  it('keeps the suggestion when saving it fails, and says why', async () => {
    const user = userEvent.setup()
    suggest.mockResolvedValue(DECISION)
    const onAdd = vi.fn().mockRejectedValue(new ApiError(0, 'Cannot reach the server.'))
    render(<Harness onAdd={onAdd} />)

    await user.click(askButton())
    await user.click(await screen.findByRole('button', { name: 'Add to notes' }))

    expect(await screen.findByText('Not saved. Cannot reach the server.')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    expect(notes().textContent).toBe('')
  })

  it('drops an answer that comes back after the term was changed', async () => {
    const user = userEvent.setup()
    let answer = (_aid: Aid) => {}
    suggest.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { rerender } = render(<Harness term="decison" />)

    await user.click(askButton())
    expect(askButton()).toHaveTextContent('Penny is thinking…')

    rerender(<Harness term="decision" />)
    expect(askButton()).toHaveTextContent('Suggest a memory aid')
    await act(async () => answer(DECISION))

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
