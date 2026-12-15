import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Word } from '../../types/word.ts'
import { QuestionCard } from './QuestionCard.tsx'
import type { Question } from './quiz.ts'

const word = (id: string, term: string): Word => ({
  id,
  term,
  meaning: `meaning of ${term}`,
  example: null,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
})

const EFFECT = word('w1', 'effect')
const AFFECT = word('w2', 'affect')
const CAUSE = word('w3', 'cause')

function renderCard(question: Question, onNext = vi.fn()) {
  render(<QuestionCard question={question} focusOnMount lastCard={false} onNext={onNext} />)
  return onNext
}

describe('QuestionCard: the word picked by mistake', () => {
  it('reports the other word picked in pick the word', async () => {
    const user = userEvent.setup()
    const onNext = renderCard({
      kind: 'choose-term',
      word: EFFECT,
      options: [AFFECT, EFFECT, CAUSE],
    })

    await user.click(screen.getByRole('button', { name: 'affect' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(onNext).toHaveBeenCalledWith(
      expect.objectContaining({ correct: false, chosenWordId: 'w2' }),
    )
  })

  it('reports no pick for a right answer', async () => {
    const user = userEvent.setup()
    const onNext = renderCard({
      kind: 'choose-term',
      word: EFFECT,
      options: [AFFECT, EFFECT, CAUSE],
    })

    await user.click(screen.getByRole('button', { name: 'effect' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(onNext.mock.calls[0]![0]).not.toHaveProperty('chosenWordId')
  })
})
