import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installFakeSpeech } from '../../test/fakeSpeech.ts'
import type { Word } from '../../types/word.ts'
import { QuestionCard } from './QuestionCard.tsx'

const ZEAL: Word = {
  id: 'w1',
  term: 'zeal',
  meaning: 'Great energy.',
  example: 'She worked with zeal.',
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
}

function renderCard(onNext = vi.fn()) {
  return render(
    <QuestionCard
      question={{ kind: 'listen-type', word: ZEAL }}
      focusOnMount
      lastCard={false}
      onNext={onNext}
    />,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('QuestionCard: type the word you hear', () => {
  it('reads the word once when it appears, and hides it until the answer', () => {
    const speech = installFakeSpeech()
    renderCard()

    expect(speech.spoken.map((one) => one.text)).toContain('zeal')
    expect(speech.last()).toMatchObject({ text: 'zeal', rate: 1 })
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('What word do you hear?')
    expect(document.body).not.toHaveTextContent(/zeal|Great energy/i)
    // Not even in a label a screen reader would read out.
    for (const button of screen.getAllByRole('button')) {
      expect(button).not.toHaveAccessibleName(/zeal/i)
    }
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toHaveFocus()
    expect(screen.getByPlaceholderText('Type what you hear')).toBeInTheDocument()
  })

  it('shows the word and its meaning after a wrong answer', async () => {
    installFakeSpeech()
    const user = userEvent.setup()
    renderCard()

    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), 'zeel{Enter}')

    expect(screen.getByText('Not quite')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent(
      'zealGreat energy.She worked with zeal.',
    )
  })

  it('reports the outcome with the time the answer took', async () => {
    let clock = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    installFakeSpeech()
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderCard(onNext)

    clock += 4_200
    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), 'zeal{Enter}')
    clock += 10_000 // reading the answer does not count
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(onNext).toHaveBeenCalledWith({
      correct: true,
      ms: 4_200,
      answeredAt: new Date(1_004_200),
    })
  })

  it('stops the reading when the card goes away', () => {
    const speech = installFakeSpeech()
    const view = renderCard()
    const cancels = speech.synth.cancel.mock.calls.length

    view.unmount()

    expect(speech.synth.cancel.mock.calls.length).toBeGreaterThan(cancels)
  })
})
