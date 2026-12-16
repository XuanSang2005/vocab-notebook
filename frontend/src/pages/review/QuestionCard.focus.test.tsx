import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Word } from '../../types/word.ts'
import type { Question } from './quiz.ts'
import { QuestionCard, type Outcome } from './QuestionCard.tsx'

const MEET: Word = {
  id: 'w-meet',
  term: 'meet hygiene standards',
  meaning: 'Đạt tiêu chuẩn vệ sinh.',
  example: 'Every kitchen must meet hygiene standards.',
  focus: 'meet',
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
}

function renderCard(question: Question, onNext = vi.fn<(outcome: Outcome) => void>()) {
  render(<QuestionCard question={question} focusOnMount lastCard={false} onNext={onNext} />)
  return onNext
}

const box = () => screen.getByRole('textbox', { name: 'Your answer' })
const hintButton = () => screen.getByRole('button', { name: /^Hint/ })

describe('QuestionCard: a phrase with key words', () => {
  it('asks for the key words only in type-term, the rest of the phrase shown', async () => {
    const user = userEvent.setup()
    const onNext = renderCard({ kind: 'type-term', word: MEET })

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Đạt tiêu chuẩn vệ sinh.')
    expect(document.body).toHaveTextContent('gap hygiene standards')
    expect(screen.getByPlaceholderText('Type the missing word')).toBeInTheDocument()

    await user.type(box(), 'meet{Enter}')

    expect(screen.getByText('Correct!')).toBeInTheDocument()
    // The phrase, filled in, and the key words in bold in the word's box.
    expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent(
      'meet hygiene standards',
    )
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(onNext).toHaveBeenCalledWith(expect.objectContaining({ correct: true, typo: false }))
  })

  it('counts the whole phrase typed as right', async () => {
    const user = userEvent.setup()
    renderCard({
      kind: 'fill-blank',
      word: MEET,
      parts: ['Every kitchen must ', ' hygiene standards.'],
      answer: 'meet',
    })

    await user.type(box(), 'meet hygiene standards{Enter}')

    expect(screen.getByText('Correct!')).toBeInTheDocument()
  })

  it('marks a slip inside the gap', async () => {
    const user = userEvent.setup()
    renderCard({
      kind: 'context-blank',
      word: MEET,
      parts: ['The café failed to ', ' hygiene standards.'],
      answer: 'met',
    })

    await user.type(box(), 'mett{Enter}')

    expect(screen.getByText('Almost! Watch the spelling:')).toBeInTheDocument()
    expect(document.body).toHaveTextContent('The café failed to met hygiene standards.')
  })
})

describe('QuestionCard: hints', () => {
  it('shows one more letter at each press, up to half the word, and says so', async () => {
    const user = userEvent.setup()
    renderCard({
      kind: 'fill-blank',
      word: MEET,
      parts: ['Every kitchen must ', ' hygiene standards.'],
      answer: 'meet',
    })
    expect(screen.queryByText(/Starts with/)).not.toBeInTheDocument()

    await user.click(hintButton())
    expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with m…')
    expect(box()).toHaveFocus()

    await user.click(hintButton())
    expect(screen.getByText(/Starts with/)).toHaveTextContent('Starts with me…')
    expect(hintButton()).toBeDisabled()
  })

  it('shows one more whole word at each press of an answer of several words', async () => {
    const user = userEvent.setup()
    const keepUp: Word = { ...MEET, id: 'w-keep', term: 'keep up with', focus: null }
    renderCard({
      kind: 'context-blank',
      word: keepUp,
      parts: ['She reads blogs to ', ' new phones.'],
      answer: 'kept up with',
    })
    // Penny's gap shows the first letters from the start.
    expect(screen.getByText(/Starts with/)).toHaveTextContent('k… u… w…')

    await user.click(hintButton())
    expect(screen.getByText(/Starts with/)).toHaveTextContent('kept u… w…')
    // The hint line is announced.
    expect(screen.getByText(/Starts with/)).toHaveAttribute('aria-live', 'polite')
  })

  it('reports a right answer found with a hint like a slip, so it is rated Hard at most', async () => {
    const user = userEvent.setup()
    const onNext = renderCard({ kind: 'type-term', word: MEET })

    await user.click(hintButton())
    await user.type(box(), 'meet{Enter}')

    expect(screen.getByText('Correct, with a hint')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(onNext).toHaveBeenCalledWith(expect.objectContaining({ correct: true, typo: true }))
  })

  it('has no hint button where nothing is typed into a gap', () => {
    renderCard({ kind: 'choose-meaning', word: MEET, options: [MEET] })
    expect(screen.queryByRole('button', { name: /^Hint/ })).not.toBeInTheDocument()
  })
})
