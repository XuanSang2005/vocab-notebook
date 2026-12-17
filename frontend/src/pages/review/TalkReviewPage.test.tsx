import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { gradeTalk, writeTalk, type Talk } from '../../api/talk.ts'
import type { DueItem, QuizAnswer, ReviewResult, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { forgetDeliveries } from './progress.ts'
import { forgetTalks } from './talk.ts'
import { TalkReviewPage } from './TalkReviewPage.tsx'

vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { due: vi.fn(), record: vi.fn() } }))
vi.mock('../../api/talk.ts', () => ({ writeTalk: vi.fn(), gradeTalk: vi.fn() }))
vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: true }))

const listDue = vi.mocked(reviewsApi.due)
const record = vi.mocked(reviewsApi.record)
const write = vi.mocked(writeTalk)
const grade = vi.mocked(gradeTalk)

function word(id: string, term: string, topicId = 'kitchen'): Word {
  return {
    id,
    term,
    meaning: `meaning of ${term}`,
    example: null,
    tags: [],
    topicId,
    createdAt: '2026-01-01',
  }
}

const HYGIENE = word('h1', 'meet hygiene standards')
const RUSH = word('r1', 'the lunch rush')
const STAFF = word('s1', 'be short-staffed')
const ORDERS = word('o1', 'take orders')
const OTHER = word('x1', 'give someone credit for', 'speaking')

const at = (state: ReviewStateName, one: Word): DueItem => ({
  word: one,
  review: { due: state === 'new' ? null : '2026-01-05T10:00:00Z', state, reps: 1, lapses: 0 },
})

const FIRST = 'How do you keep the kitchen clean when it gets very busy?'
const SECOND = 'What happens at work when fewer people come in than usual?'
const TALK: Talk = {
  questions: [
    {
      question: FIRST,
      wordIds: ['h1', 'r1'],
      sample: 'During the lunch rush we still meet hygiene standards.',
    },
    {
      question: SECOND,
      wordIds: ['s1', 'o1'],
      sample: 'When we are short-staffed, I take orders too.',
    },
  ],
}

/** Every answer sent so far, in the order sent. */
const sentAnswers = (): QuizAnswer[] => record.mock.calls.flatMap(([answers]) => answers)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/review/talk']}>
      <Routes>
        <Route path="/app/review/talk" element={<TalkReviewPage />} />
        <Route path="/app/review" element={<p>The usual review</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  forgetDeliveries()
  forgetTalks()
  for (const mock of [listDue, record, write, grade]) mock.mockReset()
  listDue.mockResolvedValue([
    at('review', OTHER),
    at('new', ORDERS),
    at('review', HYGIENE),
    at('learning', RUSH),
    at('relearning', STAFF),
  ])
  write.mockResolvedValue(TALK)
  record.mockImplementation(async (answers) =>
    answers.map((one): ReviewResult => ({
      wordId: one.wordId,
      due: new Date(Date.now() + 4 * 86_400_000).toISOString(),
      state: 'review',
    })),
  )
})

describe('TalkReviewPage', () => {
  it('asks Penny about the due words of one topic, words met before first', async () => {
    write.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(await screen.findByText('Penny is thinking of questions…')).toBeInTheDocument()
    // The page asks Penny from an effect, which can run just after the message is drawn.
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    expect(write).toHaveBeenCalledWith(['h1', 'r1', 's1', 'o1'])
  })

  it('asks each question with its words, grades each word, and saves each word’s result', async () => {
    const user = userEvent.setup()
    grade.mockResolvedValue({
      words: [
        { wordId: 'h1', verdict: 'correct', note: 'Dùng đúng.' },
        { wordId: 'r1', verdict: 'minor', note: 'Thiếu "the".' },
      ],
      feedback: 'Trả lời đúng câu hỏi.',
      better: 'We clean every hour to meet hygiene standards, even during the lunch rush.',
    })
    renderPage()

    expect(await screen.findByRole('heading', { name: FIRST })).toBeInTheDocument()
    expect(screen.getByText('Question 1 of 2')).toBeInTheDocument()
    const chips = within(screen.getByRole('list', { name: 'Words to use' }))
    expect(chips.getAllByRole('listitem').map((chip) => chip.textContent)).toEqual([
      'meet hygiene standards',
      'the lunch rush',
    ])

    await user.type(
      screen.getByRole('textbox', { name: 'Your answer' }),
      'We clean every hour to meet hygiene standards, even in lunch rush.{Enter}',
    )

    const verdicts = await screen.findByRole('list', { name: 'How you used the words' })
    expect(within(verdicts).getByText('used well')).toBeInTheDocument()
    expect(within(verdicts).getByText('a small slip')).toBeInTheDocument()
    expect(screen.getByText('Trả lời đúng câu hỏi.')).toBeInTheDocument()
    expect(screen.getByText(/even during the lunch rush\.$/)).toBeInTheDocument()
    expect(grade).toHaveBeenCalledWith({
      question: FIRST,
      wordIds: ['h1', 'r1'],
      answer: 'We clean every hour to meet hygiene standards, even in lunch rush.',
    })

    await user.click(screen.getByRole('button', { name: 'Next question' }))
    await waitFor(() => expect(sentAnswers()).toHaveLength(2))
    expect(sentAnswers()[0]).toMatchObject({ wordId: 'h1', kind: 'talk-answer', correct: true })
    expect(sentAnswers()[0]!.typo).toBeUndefined()
    expect(sentAnswers()[1]).toMatchObject({
      wordId: 'r1',
      kind: 'talk-answer',
      correct: true,
      typo: true,
    })

    // The second question is given up: both its words count as wrong, and Penny's answer shows.
    expect(await screen.findByRole('heading', { name: SECOND })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'I don’t know' }))
    expect(screen.getByText('When we are short-staffed, I take orders too.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See how it went' }))

    await waitFor(() => expect(sentAnswers()).toHaveLength(4))
    expect(sentAnswers().slice(2)).toEqual([
      expect.objectContaining({ wordId: 's1', kind: 'talk-answer', correct: false }),
      expect.objectContaining({ wordId: 'o1', kind: 'talk-answer', correct: false }),
    ])
    expect(screen.getByRole('heading', { name: '2 of 4 words used well' })).toBeInTheDocument()
    const summary = within(screen.getByRole('list', { name: 'Words in this talk' }))
    expect(summary.getAllByRole('listitem')).toHaveLength(4)
    expect(await summary.findAllByText('Back in 4 days')).toHaveLength(4)
  })

  it('lets the learner try again or judge the answer when Penny cannot grade it', async () => {
    const user = userEvent.setup()
    grade.mockRejectedValue(new ApiError(503, 'The helper is busy. Try again in a moment.'))
    renderPage()

    await user.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'We meet hygiene standards in the lunch rush.{Enter}',
    )
    expect(await screen.findByText('The helper is busy. Try again in a moment.')).toBeVisible()
    expect(screen.getByText('During the lunch rush we still meet hygiene standards.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(grade).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('The helper is busy. Try again in a moment.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'I used them right' }))
    await waitFor(() => expect(sentAnswers()).toHaveLength(2))
    // Judged by the learner: right, but counted with care, like a slip.
    expect(sentAnswers()).toEqual([
      expect.objectContaining({ wordId: 'h1', correct: true, typo: true }),
      expect.objectContaining({ wordId: 'r1', correct: true, typo: true }),
    ])
    expect(await screen.findByRole('heading', { name: SECOND })).toBeInTheDocument()
  })

  it('explains when Penny cannot think of questions, and offers the usual review', async () => {
    const user = userEvent.setup()
    write.mockRejectedValue(new ApiError(503, 'The helper is not available right now.'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Penny can’t talk right now')
    expect(screen.getByText('The helper is not available right now.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(write).toHaveBeenCalledTimes(2))

    await user.click(screen.getByRole('link', { name: 'Review the usual way' }))
    expect(screen.getByText('The usual review')).toBeInTheDocument()
  })

  it('says a talk needs more words when too few are due', async () => {
    listDue.mockResolvedValue([at('review', HYGIENE), at('review', RUSH)])
    renderPage()

    expect(
      await screen.findByRole('heading', { name: 'A talk needs at least 4 words' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/You have 2 words to review right now/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review the usual way' })).toBeInTheDocument()
    expect(write).not.toHaveBeenCalled()
  })
})
