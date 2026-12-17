import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gradeSentence, practiceQuestions } from '../../api/agent.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import type { DueItem, QuizAnswer, ReviewResult, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { clearPrepared, prepare } from './prepared.ts'
import { forgetDeliveries } from './progress.ts'
import { clearKeptReviews } from './resume.ts'
import { ReviewPage } from './ReviewPage.tsx'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn() } }
})
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))
vi.mock('../../api/reviews.ts', () => ({
  reviewsApi: { due: vi.fn(), summary: vi.fn(), record: vi.fn(), missed: vi.fn() },
}))
vi.mock('../../api/progress.ts', () => ({ progressApi: { get: () => new Promise(() => {}) } }))
vi.mock('../../api/agent.ts', () => ({
  AGENT_CONNECTED: true,
  practiceQuestions: vi.fn(),
  gradeSentence: vi.fn(),
}))

const listWords = vi.mocked(wordsApi.list)
const listDue = vi.mocked(reviewsApi.due)
const record = vi.mocked(reviewsApi.record)
const write = vi.mocked(practiceQuestions)
const grade = vi.mocked(gradeSentence)

function word(id: string, term: string, meaning: string, example: string | null = null): Word {
  return { id, term, meaning, example, tags: [], topicId: null, createdAt: '2026-01-01T10:00:00Z' }
}

const KEEP_UP = word(
  'k1',
  'keep up with',
  'stay up to date',
  'I read the news to keep up with technology.',
)
const HOOD = word('h1', 'under the hood', 'how something works inside')
const LAYOVER = word('l1', 'layover', 'a short stop between flights', 'A six-hour layover.')
const GIDDY = word('g1', 'giddy', 'dizzy with happiness')
const WORDS = [KEEP_UP, HOOD, LAYOVER, GIDDY]

/** A due word, in the given review state. */
const at = (state: ReviewStateName, one: Word): DueItem => ({
  word: one,
  review: { due: state === 'new' ? null : '2026-01-05T10:00:00Z', state, reps: 2, lapses: 0 },
})

/** Every answer sent so far, in the order sent. */
const sentAnswers = (): QuizAnswer[] => record.mock.calls.flatMap(([answers]) => answers)

function renderReview() {
  return render(
    <MemoryRouter initialEntries={['/app/review']}>
      <Routes>
        <Route path="/app/review" element={<ReviewPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  forgetDeliveries()
  clearPrepared()
  clearKeptReviews()
  for (const mock of [listWords, listDue, record, write, grade]) mock.mockReset()
  listWords.mockResolvedValue(WORDS)
  vi.mocked(topicsApi.list).mockResolvedValue([])
  vi.mocked(reviewsApi.missed).mockResolvedValue([])
  record.mockImplementation(async (answers) =>
    [...new Set(answers.map((one) => one.wordId))].map((wordId): ReviewResult => ({
      wordId,
      due: '2026-02-01T10:00:00Z',
      state: 'review',
    })),
  )
  // With this number a shuffle leaves the order as it was.
  vi.spyOn(Math, 'random').mockReturnValue(0.999)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ReviewPage with Penny', () => {
  it('asks new words with the app’s own kinds, without asking Penny', async () => {
    listDue.mockResolvedValue([at('new', LAYOVER), at('new', GIDDY)])

    renderReview()

    expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.queryByText('fill in the gap')).not.toBeInTheDocument()
    expect(write).not.toHaveBeenCalled()
  })

  it('offers a review with a story at the start, when at least four words are due', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue(WORDS.map((one) => at('new', one)))
    renderReview()

    const story = await screen.findByRole('link', { name: 'Review with a story' })
    expect(story).toHaveAttribute('href', '/app/review/story')
    expect(screen.getByRole('link', { name: 'Talk with Penny' })).toHaveAttribute(
      'href',
      '/app/review/talk',
    )

    // Once the review is under way, the offer is gone.
    // The first question asks to pick a meaning: any pick answers it.
    const answers = screen.getByRole('list', { name: 'Answers' })
    await user.click(within(answers).getAllByRole('button')[0]!)
    await user.click(screen.getByRole('button', { name: /Next|See the result/ }))
    expect(screen.queryByRole('link', { name: 'Review with a story' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Talk with Penny' })).not.toBeInTheDocument()
  })

  it('does not offer a story with fewer than four words due', async () => {
    listDue.mockResolvedValue([at('new', LAYOVER), at('new', GIDDY), at('new', HOOD)])
    renderReview()

    expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Review with a story' })).not.toBeInTheDocument()
  })

  it('asks a word being learned in a new sentence Penny wrote', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue([at('learning', KEEP_UP)])
    write.mockResolvedValue([
      {
        wordId: 'k1',
        kind: 'context-blank',
        parts: ['She reads blogs every day to ', ' new phones.'],
        answer: 'keep up with',
      },
    ])

    renderReview()

    expect(await screen.findByText('fill in the gap')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'She reads blogs every day to gap new phones.',
    )
    expect(screen.getByText('k… u… w…')).toBeInTheDocument()
    expect(write).toHaveBeenCalledWith([{ wordId: 'k1', kind: 'context-blank' }])

    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), 'keep up with{Enter}')
    expect(screen.getByText('Correct!')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See the result' }))

    await waitFor(() => expect(sentAnswers()).toHaveLength(1))
    expect(sentAnswers()[0]).toMatchObject({ wordId: 'k1', kind: 'context-blank', correct: true })
  })

  it('takes the word in another form as right but for a slip', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue([at('learning', KEEP_UP)])
    write.mockResolvedValue([
      {
        wordId: 'k1',
        kind: 'context-blank',
        parts: ['Last year she ', ' every new phone.'],
        answer: 'kept up with',
      },
    ])

    renderReview()
    await user.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'keep up with{Enter}',
    )

    expect(screen.getByText('Almost! Watch the spelling:')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See the result' }))
    await waitFor(() => expect(sentAnswers()).toHaveLength(1))
    expect(sentAnswers()[0]).toMatchObject({ kind: 'context-blank', correct: true, typo: true })
  })

  it('shows Penny’s notes once a sentence is picked', async () => {
    const user = userEvent.setup()
    // Two words being learned: the first gets a new sentence, the second three to pick from.
    listDue.mockResolvedValue([at('learning', KEEP_UP), at('learning', HOOD)])
    write.mockResolvedValue([
      {
        wordId: 'k1',
        kind: 'context-blank',
        parts: ['She reads blogs to ', ' new phones.'],
        answer: 'keep up with',
      },
      {
        wordId: 'h1',
        kind: 'pick-usage',
        options: [
          { sentence: 'He hid the keys under the hood of his bed.', note: 'Sai nghĩa.' },
          { sentence: 'The app looks simple, but a lot happens under the hood.', note: 'Đúng.' },
          { sentence: 'She explained the under the hood of it.', note: 'Sai ngữ pháp.' },
        ],
        answer: 1,
      },
    ])

    renderReview()
    await user.type(
      await screen.findByRole('textbox', { name: 'Your answer' }),
      'keep up with{Enter}',
    )
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('which sentence is right?')).toBeInTheDocument()
    expect(screen.queryByText('Sai nghĩa.')).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'He hid the keys under the hood of his bed.' }),
    )

    expect(screen.getByText('Not quite')).toBeInTheDocument()
    expect(screen.getByText('Sai nghĩa.')).toBeInTheDocument()
    expect(screen.getByText('Đúng.')).toBeInTheDocument()
    expect(screen.getByText('Sai ngữ pháp.')).toBeInTheDocument()
    // Both words were asked for in one request.
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('asks the word another way when Penny cannot write the question', async () => {
    listDue.mockResolvedValue([at('learning', KEEP_UP)])
    write.mockRejectedValue(new ApiError(503, 'The helper is not available right now.'))

    renderReview()

    expect(await screen.findByText('fill in the blank')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('I read the news to')
  })

  it('asks the word another way when Penny has reached the daily limit', async () => {
    listDue.mockResolvedValue([at('learning', KEEP_UP)])
    write.mockRejectedValue(new ApiError(429, 'Penny has helped you a lot today.'))

    renderReview()

    expect(await screen.findByText('fill in the blank')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('I read the news to')
  })

  it('asks the word another way at once when the learner does not want to wait', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue([at('learning', KEEP_UP)])
    write.mockReturnValue(new Promise(() => {}))

    renderReview()
    expect(await screen.findByText('Penny is writing a question about this word…')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ask me another way' }))

    expect(screen.getByText('fill in the blank')).toBeInTheDocument()
  })

  it('has Penny grade a sentence of the learner’s own, and counts a small slip like a typo', async () => {
    const user = userEvent.setup()
    // Two learned words: the first is to be translated, the second used in a sentence. The
    // sentence comes first, as Penny has nothing to write for it.
    listDue.mockResolvedValue([at('review', HOOD), at('review', KEEP_UP)])
    write.mockReturnValue(new Promise(() => {}))
    grade.mockResolvedValue({
      verdict: 'minor',
      feedback: 'Dùng đúng "keep up with", nhưng thiếu "the".',
      better: 'I read blogs to keep up with the news.',
    })

    renderReview()
    expect(await screen.findByText('write your own sentence')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('keep up with')
    await user.type(
      screen.getByRole('textbox', { name: 'Your sentence' }),
      'I read blogs to keep up with news.{Enter}',
    )

    expect(await screen.findByText('Almost! One small slip:')).toBeInTheDocument()
    expect(screen.getByText('Dùng đúng "keep up with", nhưng thiếu "the".')).toBeInTheDocument()
    expect(screen.getByText('I read blogs to keep up with the news.')).toBeInTheDocument()
    expect(grade).toHaveBeenCalledWith({
      wordId: 'k1',
      kind: 'write-sentence',
      answer: 'I read blogs to keep up with news.',
    })

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Penny is writing a question about this word…')).toBeVisible()
    expect(write).toHaveBeenCalledWith([{ wordId: 'h1', kind: 'translate' }])
  })

  it('has Penny grade a translation, and shows a good one when it is wrong', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue([at('review', KEEP_UP)])
    write.mockResolvedValue([
      {
        wordId: 'k1',
        kind: 'translate',
        vietnamese: 'Tôi đọc tin tức mỗi ngày để theo kịp công nghệ.',
        reference: 'I read the news every day to keep up with technology.',
      },
    ])
    grade.mockResolvedValue({
      verdict: 'wrong',
      feedback: 'Câu chưa dùng "keep up with".',
      better: 'I read the news every day to keep up with technology.',
    })

    renderReview()
    expect(await screen.findByText('translate into English')).toBeInTheDocument()
    await user.type(
      screen.getByRole('textbox', { name: 'Your sentence' }),
      'I read news daily for technology.{Enter}',
    )

    expect(await screen.findByText('Not quite')).toBeInTheDocument()
    expect(screen.getByText('One way to say it:')).toBeInTheDocument()
    expect(grade).toHaveBeenCalledWith({
      wordId: 'k1',
      kind: 'translate',
      answer: 'I read news daily for technology.',
      source: 'Tôi đọc tin tức mỗi ngày để theo kịp công nghệ.',
    })

    // A wrong answer brings the word back, asked the app's own way this time.
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByText('translate into English')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
  })

  it('has Penny ask a question to answer with a learned word, and grade the answer', async () => {
    const user = userEvent.setup()
    write.mockResolvedValue([
      {
        wordId: 'k1',
        kind: 'answer-question',
        question: 'How do you stay informed about new gadgets?',
        sample: 'I follow a few tech blogs to keep up with new gadgets.',
      },
    ])
    prepare([{ word: KEEP_UP, kind: 'answer-question' }])
    await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    listDue.mockResolvedValue([at('review', KEEP_UP)])
    grade.mockResolvedValue({
      verdict: 'minor',
      feedback: 'Dùng đúng "keep up with", nhưng thiếu "the".',
      better: 'I watch videos to keep up with the latest phones.',
    })

    renderReview()
    expect(await screen.findByText('answer Penny’s question')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'How do you stay informed about new gadgets?' }),
    ).toBeInTheDocument()
    expect(screen.getByText('keep up with')).toBeInTheDocument()
    await user.type(
      screen.getByRole('textbox', { name: 'Your answer' }),
      'I watch videos to keep up with latest phones.{Enter}',
    )

    expect(await screen.findByText('Almost! One small slip:')).toBeInTheDocument()
    expect(screen.getByText('One way to answer:')).toBeInTheDocument()
    expect(grade).toHaveBeenCalledWith({
      wordId: 'k1',
      kind: 'answer-question',
      answer: 'I watch videos to keep up with latest phones.',
      source: 'How do you stay informed about new gadgets?',
    })

    await user.click(screen.getByRole('button', { name: 'See the result' }))
    await waitFor(() => expect(sentAnswers()).toHaveLength(1))
    // Right but for a slip: counted like a typo, so the word comes back a little sooner.
    expect(sentAnswers()[0]).toMatchObject({
      wordId: 'k1',
      kind: 'answer-question',
      correct: true,
      typo: true,
    })
  })

  it('lets the learner judge the sentence when Penny cannot grade it', async () => {
    const user = userEvent.setup()
    listDue.mockResolvedValue([at('review', HOOD), at('review', KEEP_UP)])
    write.mockReturnValue(new Promise(() => {}))
    grade.mockRejectedValue(new ApiError(503, 'The helper is busy. Try again in a moment.'))

    renderReview()
    await user.type(
      await screen.findByRole('textbox', { name: 'Your sentence' }),
      'I keep up with the news.{Enter}',
    )

    expect(await screen.findByText('The helper is busy. Try again in a moment.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'I got it right' }))

    // The translation Penny is still writing is asked another way; answering it ends the review.
    await user.click(screen.getByRole('button', { name: 'Ask me another way' }))
    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), 'under the hood{Enter}')
    await user.click(screen.getByRole('button', { name: 'See the result' }))

    await waitFor(() => expect(sentAnswers()).toHaveLength(2))
    // Judged by the learner: right, but counted with care, like a slip.
    expect(sentAnswers()[0]).toMatchObject({
      wordId: 'k1',
      kind: 'write-sentence',
      correct: true,
      typo: true,
    })
    expect(sentAnswers()[1]).toMatchObject({ wordId: 'h1', kind: 'type-term', correct: true })
  })
  describe('questions Penny wrote before the page opened', () => {
    const blank = {
      wordId: 'k1',
      kind: 'context-blank' as const,
      parts: ['She reads blogs to ', ' new phones.'],
      answer: 'keep up with',
    }

    it('asks a written one at once, without asking Penny again', async () => {
      const user = userEvent.setup()
      // Not the kind the review would choose itself (that is context-blank, first in turn).
      const usage = {
        wordId: 'k1',
        kind: 'pick-usage' as const,
        options: [
          { sentence: 'I keep up with the news.', note: 'Đúng.' },
          { sentence: 'I keep up the news with.', note: 'Sai.' },
          { sentence: 'I keep with up the news.', note: 'Sai.' },
        ],
        answer: 0,
      }
      write.mockResolvedValue([usage])
      prepare([{ word: KEEP_UP, kind: 'pick-usage' }])
      await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
      await Promise.resolve()
      listDue.mockResolvedValue([at('learning', KEEP_UP)])

      renderReview()

      expect(await screen.findByText('which sentence is right?')).toBeInTheDocument()
      expect(write).toHaveBeenCalledTimes(1)

      // Answered, it is used up: the next review of the word gets a new question.
      write.mockResolvedValue([blank])
      await user.click(screen.getByRole('button', { name: 'I keep up with the news.' }))
      await user.click(screen.getByRole('button', { name: 'See the result' }))
      await user.click(screen.getByRole('button', { name: 'Start again' }))
      await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(2))
      expect(await screen.findByText('fill in the gap')).toBeInTheDocument()
    })

    it('waits for one still being written instead of asking again', async () => {
      let finish: (questions: (typeof blank)[]) => void = () => {}
      write.mockReturnValue(new Promise((resolve) => (finish = resolve)))
      prepare([{ word: KEEP_UP, kind: 'context-blank' }])
      listDue.mockResolvedValue([at('learning', KEEP_UP)])

      renderReview()
      expect(await screen.findByText('Penny is writing a question about this word…')).toBeVisible()

      finish([blank])
      expect(await screen.findByText('fill in the gap')).toBeInTheDocument()
      expect(write).toHaveBeenCalledTimes(1)
    })

    it('does not use a question written about an older text of the word', async () => {
      write.mockResolvedValue([blank])
      prepare([{ word: KEEP_UP, kind: 'context-blank' }])
      await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(1))
      const edited = { ...KEEP_UP, meaning: 'stay informed' }
      listWords.mockResolvedValue([edited, HOOD, LAYOVER, GIDDY])
      listDue.mockResolvedValue([at('learning', edited)])
      write.mockReturnValue(new Promise(() => {}))

      renderReview()

      expect(await screen.findByText('Penny is writing a question about this word…')).toBeVisible()
      expect(write).toHaveBeenCalledTimes(2)
    })
  })
})
