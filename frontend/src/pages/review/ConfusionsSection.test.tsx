import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { confusionsApi } from '../../api/confusions.ts'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import type { ConfusablePair, WordComparison } from '../../types/confusion.ts'
import type { Word } from '../../types/word.ts'
import { ConfusionsSection } from './ConfusionsSection.tsx'
import { forgetDeliveries } from './progress.ts'

vi.mock('../../api/confusions.ts', () => ({
  confusionsApi: { list: vi.fn(), compare: vi.fn() },
}))
vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { record: vi.fn() } }))
const list = vi.mocked(confusionsApi.list)
const compare = vi.mocked(confusionsApi.compare)
const record = vi.mocked(reviewsApi.record)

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

const PAIR: ConfusablePair = {
  words: [EFFECT, AFFECT],
  times: 3,
  lastConfusedAt: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
}

const CARD: WordComparison = {
  wordIds: ['w1', 'w2'],
  explanation: '"effect" là danh từ; "affect" là động từ.',
  examples: [
    { wordId: 'w1', sentence: 'The law had a big effect on prices.', answer: 'effect' },
    { wordId: 'w2', sentence: 'The rain affected our plans.', answer: 'affected' },
  ],
}

beforeEach(() => {
  list.mockReset()
  compare.mockReset()
  record.mockReset()
  record.mockImplementation(async (answers) =>
    answers.map((one) => ({
      wordId: one.wordId,
      due: '2026-03-05T09:00:00.000Z',
      state: 'review',
    })),
  )
  forgetDeliveries()
})

describe('ConfusionsSection', () => {
  it('lists the pairs the learner mixes up', async () => {
    list.mockResolvedValue([PAIR])
    render(<ConfusionsSection />)

    const section = await screen.findByRole('region', { name: 'Words you mix up' })
    const button = within(section).getByRole('button', {
      name: 'effect and affect, mixed up 3 times',
    })
    expect(button).toHaveTextContent('2 hours ago')
    expect(list).toHaveBeenCalledWith(30)
  })

  it('shows nothing when there is no pair, or when they cannot load', async () => {
    list.mockResolvedValue([])
    const view = render(<ConfusionsSection />)
    await vi.waitFor(() => expect(list).toHaveBeenCalled())
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    view.unmount()

    list.mockRejectedValue(new ApiError(500, 'Down.'))
    render(<ConfusionsSection />)
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('opens Penny’s comparison card for a pair', async () => {
    list.mockResolvedValue([PAIR])
    let finish: (card: WordComparison) => void = () => {}
    compare.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const user = userEvent.setup()
    render(<ConfusionsSection />)

    await user.click(await screen.findByRole('button', { name: /effect and affect/ }))

    const dialog = screen.getByRole('dialog', { name: 'effect or affect?' })
    expect(within(dialog).getByRole('status')).toHaveTextContent('Penny is comparing')
    expect(compare).toHaveBeenCalledWith(['w1', 'w2'])

    finish(CARD)
    expect(await within(dialog).findByText(CARD.explanation)).toBeInTheDocument()
    const examples = within(dialog).getByRole('list', { name: 'Examples' })
    expect(examples).toHaveTextContent('The law had a big effect on prices.')
    expect(examples).toHaveTextContent('The rain affected our plans.')
  })

  it('says so when the card cannot be written, and tries again', async () => {
    list.mockResolvedValue([PAIR])
    compare.mockRejectedValueOnce(new ApiError(502, 'Penny could not compare these words.'))
    compare.mockResolvedValueOnce(CARD)
    const user = userEvent.setup()
    render(<ConfusionsSection />)

    await user.click(await screen.findByRole('button', { name: /effect and affect/ }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Penny could not compare these words.')).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Try again' }))
    expect(await within(dialog).findByText(CARD.explanation)).toBeInTheDocument()
  })

  it('practices the pair: which word fits each sentence, saved as reviews', async () => {
    list.mockResolvedValue([PAIR])
    compare.mockResolvedValue(CARD)
    const user = userEvent.setup()
    render(<ConfusionsSection />)
    await user.click(await screen.findByRole('button', { name: /effect and affect/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(await within(dialog).findByRole('button', { name: 'Practice this pair' }))

    const answers: string[] = []
    for (let question = 0; question < 2; question++) {
      const prompt = within(dialog).getByRole('heading', { level: 3 })
      // Pick the wrong word for the first sentence, the right one for the second.
      const fits = prompt.textContent!.includes('prices') ? 'effect' : 'affect'
      const other = fits === 'effect' ? 'affect' : 'effect'
      expect(prompt).not.toHaveTextContent(/\baffected\b|\beffect\b/)
      await user.click(within(dialog).getByRole('button', { name: question === 0 ? other : fits }))
      expect(within(dialog).getByText(question === 0 ? 'Not quite' : 'Correct!')).toBeVisible()
      answers.push(fits)
      await user.click(
        within(dialog).getByRole('button', { name: question === 0 ? 'Next' : 'See the result' }),
      )
    }

    expect(within(dialog).getByText('1 of 2 right')).toBeVisible()
    const sent = record.mock.calls.flatMap(([batch]) => batch)
    expect(sent).toHaveLength(2)
    const firstId = answers[0] === 'effect' ? 'w1' : 'w2'
    const secondId = answers[1] === 'effect' ? 'w1' : 'w2'
    expect(sent[0]).toMatchObject({
      wordId: firstId,
      kind: 'pick-between',
      correct: false,
      chosenWordId: firstId === 'w1' ? 'w2' : 'w1',
    })
    expect(sent[1]).toMatchObject({ wordId: secondId, kind: 'pick-between', correct: true })
    expect(sent[1]).not.toHaveProperty('chosenWordId')

    await user.click(within(dialog).getByRole('button', { name: 'Back to the card' }))
    expect(within(dialog).getByText(CARD.explanation)).toBeInTheDocument()
  })
})
