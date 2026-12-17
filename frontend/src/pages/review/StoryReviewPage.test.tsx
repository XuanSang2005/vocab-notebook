import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { writeStory, type Story } from '../../api/story.ts'
import { wordsApi } from '../../api/words.ts'
import type { DueItem, QuizAnswer, ReviewResult, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { forgetDeliveries } from './progress.ts'
import { forgetStories } from './story.ts'
import { StoryReviewPage } from './StoryReviewPage.tsx'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn() } }
})
vi.mock('../../api/reviews.ts', () => ({ reviewsApi: { due: vi.fn(), record: vi.fn() } }))
vi.mock('../../api/story.ts', () => ({ writeStory: vi.fn() }))
vi.mock('../../api/agent.ts', () => ({ AGENT_CONNECTED: true }))

const listWords = vi.mocked(wordsApi.list)
const listDue = vi.mocked(reviewsApi.due)
const record = vi.mocked(reviewsApi.record)
const write = vi.mocked(writeStory)

function word(id: string, term: string, meaning: string): Word {
  return { id, term, meaning, example: null, tags: [], topicId: 'travel', createdAt: '2026-01-01' }
}

const AFFECT = word('a1', 'affect', 'ảnh hưởng')
const KEEP_UP = word('k1', 'keep up with', 'theo kịp')
const LAYOVER = word('l1', 'layover', 'chặng dừng')
const GIDDY = word('g1', 'giddy', 'choáng váng vì vui')
const EXTRA = word('x1', 'wander', 'đi lang thang')
const WORDS = [AFFECT, KEEP_UP, LAYOVER, GIDDY, EXTRA]

const at = (state: ReviewStateName, one: Word): DueItem => ({
  word: one,
  review: { due: state === 'new' ? null : '2026-01-05T10:00:00Z', state, reps: 1, lapses: 0 },
})

const STORY: Story = {
  segments: [
    { type: 'text', text: 'Mai had a long ' },
    { type: 'blank', wordId: 'l1', answer: 'layover' },
    { type: 'text', text: ' in Doha. She read the news to ' },
    { type: 'blank', wordId: 'k1', answer: 'keep up with' },
    { type: 'text', text: ' home. A storm had ' },
    { type: 'blank', wordId: 'a1', answer: 'affected' },
    { type: 'text', text: ' many flights, and she felt ' },
    { type: 'blank', wordId: 'g1', answer: 'giddy' },
    { type: 'text', text: ' when hers was called.' },
  ],
  questions: [
    {
      question: 'Why were flights late?',
      options: ['A storm.', 'A strike.', 'A holiday.'],
      answer: 0,
    },
  ],
}

/** Every answer sent so far, in the order sent. */
const sentAnswers = (): QuizAnswer[] => record.mock.calls.flatMap(([answers]) => answers)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/review/story']}>
      <Routes>
        <Route path="/app/review/story" element={<StoryReviewPage />} />
        <Route path="/app/review" element={<p>The usual review</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const gap = (n: number) => screen.getByRole('textbox', { name: `Gap ${n} of 4` })

beforeEach(() => {
  forgetDeliveries()
  forgetStories()
  for (const mock of [listWords, listDue, record, write]) mock.mockReset()
  listWords.mockResolvedValue(WORDS)
  listDue.mockResolvedValue([
    at('new', EXTRA),
    at('review', AFFECT),
    at('review', KEEP_UP),
    at('learning', LAYOVER),
    at('relearning', GIDDY),
  ])
  write.mockResolvedValue(STORY)
  record.mockImplementation(async (answers) =>
    answers.map((one): ReviewResult => ({
      wordId: one.wordId,
      due: new Date(Date.now() + 4 * 86_400_000).toISOString(),
      state: 'review',
    })),
  )
})

describe('StoryReviewPage', () => {
  it('shows more of the gap the cursor is in at each hint, and rates a gap found so Hard', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText(/Mai had a long/)

    await user.click(gap(2))
    await user.click(screen.getByRole('button', { name: 'Hint: show more of gap 2' }))

    expect(gap(2)).toHaveAttribute('placeholder', 'keep u… w…')
    expect(gap(2)).toHaveFocus()
    expect(screen.getByText('Gap 2 starts with keep u… w…')).toHaveAttribute('aria-live', 'polite')

    await user.type(gap(1), 'layover')
    await user.type(gap(2), 'keep up with')
    await user.click(screen.getByRole('button', { name: 'Check answers' }))

    expect(await screen.findByText('Right, with a hint')).toBeInTheDocument()
    await waitFor(() => expect(record).toHaveBeenCalled())
    const sent = sentAnswers()
    expect(sent.find((one) => one.wordId === 'k1')).toMatchObject({ correct: true, typo: true })
    expect(sent.find((one) => one.wordId === 'l1')).not.toHaveProperty('typo')
  })

  it('asks Penny for a story with the due words, words met before first', async () => {
    write.mockReturnValue(new Promise(() => {}))
    renderPage()

    expect(await screen.findByText('Penny is writing your story…')).toBeInTheDocument()
    expect(write).toHaveBeenCalledTimes(1)
    expect(write).toHaveBeenCalledWith(['a1', 'k1', 'l1', 'g1', 'x1'])
  })

  it('shows the passage with a box for each gap, hinting the first letters', async () => {
    renderPage()

    expect(await screen.findByText(/Mai had a long/)).toBeInTheDocument()
    expect(gap(1)).toHaveAttribute('placeholder', 'l…')
    expect(gap(2)).toHaveAttribute('placeholder', 'k… u… w…')
    expect(gap(4)).toHaveAttribute('placeholder', 'g…')
    // The words themselves are not on the page before the answers are checked.
    expect(screen.queryByText(/layover/)).not.toBeInTheDocument()
    expect(screen.queryByText('ảnh hưởng')).not.toBeInTheDocument()
  })

  it('grades each gap and sends one story-blank answer per word', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByRole('textbox', { name: 'Gap 1 of 4' }), 'layover')
    await user.type(gap(2), 'keep up wth')
    await user.type(gap(3), 'affect')
    await user.type(gap(4), 'happy')
    await user.click(screen.getByRole('button', { name: 'Check answers' }))

    expect(await screen.findByText('3 of 4 right')).toBeInTheDocument()
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    const answers = sentAnswers()
    expect(
      answers.map(({ wordId, kind, correct, typo }) => ({ wordId, kind, correct, typo })),
    ).toEqual([
      { wordId: 'l1', kind: 'story-blank', correct: true, typo: undefined },
      // A spelling slip, and the word in another form ("affect" for "affected"): right, but
      // rated at most Hard.
      { wordId: 'k1', kind: 'story-blank', correct: true, typo: true },
      { wordId: 'a1', kind: 'story-blank', correct: true, typo: true },
      { wordId: 'g1', kind: 'story-blank', correct: false, typo: undefined },
    ])
    for (const one of answers) expect(typeof one.ms).toBe('number')

    // The whole passage, the words in place, and what was wrong.
    const passage = screen.getByRole('region', { name: 'The story' })
    expect(within(passage).getByRole('button', { name: /^giddy/ })).toBeInTheDocument()
    expect(screen.getByText('You wrote “happy”')).toBeInTheDocument()
    expect(await screen.findAllByText('Back in 4 days')).toHaveLength(4)
  })

  it('writes another story with the words due next, once the answers are saved', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Show the words' }))
    await screen.findByText('Progress saved.')
    listDue.mockResolvedValue([LAYOVER, GIDDY, EXTRA, AFFECT].map((one) => at('review', one)))
    await user.click(screen.getByRole('button', { name: 'Another story' }))

    await waitFor(() => expect(write).toHaveBeenCalledTimes(2))
    expect(write).toHaveBeenLastCalledWith(['l1', 'g1', 'x1', 'a1'])
  })

  it('goes to the next gap on Enter, and checks the answers on Enter in the last one', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByRole('textbox', { name: 'Gap 1 of 4' }), 'layover{Enter}')
    expect(gap(2)).toHaveFocus()
    await user.click(gap(4))
    await user.keyboard('giddy{Enter}')

    expect(await screen.findByText('2 of 4 right')).toBeInTheDocument()
  })

  it('shows a word’s Vietnamese meaning when it is tapped in the passage', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.type(await screen.findByRole('textbox', { name: 'Gap 1 of 4' }), 'layover')
    await user.click(screen.getByRole('button', { name: 'Check answers' }))

    const passage = await screen.findByRole('region', { name: 'The story' })
    const layover = within(passage).getByRole('button', { name: /^layover/ })
    expect(within(passage).queryByText('chặng dừng')).not.toBeInTheDocument()
    await user.click(layover)
    expect(within(passage).getByText('chặng dừng')).toBeInTheDocument()
    expect(layover).toHaveAttribute('aria-expanded', 'true')
  })

  it('asks the comprehension questions after the check, without grading them', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Show the words' }))
    expect(await screen.findByText('Why were flights late?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'A strike.' }))

    expect(screen.getByText('Not quite: it was “A storm.”')).toBeInTheDocument()
    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    // Only the four gaps, each wrong (left empty), went to spaced repetition.
    expect(sentAnswers()).toHaveLength(4)
    expect(sentAnswers().every((one) => !one.correct)).toBe(true)
  })

  it('offers to save again when the answers could not be saved', async () => {
    const user = userEvent.setup()
    record.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderPage()

    await user.type(await screen.findByRole('textbox', { name: 'Gap 1 of 4' }), 'layover')
    await user.click(screen.getByRole('button', { name: 'Check answers' }))
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
    expect(record.mock.calls[1]![0]).toHaveLength(4)
    expect(await screen.findByText('Progress saved.')).toBeInTheDocument()
  })

  it('explains when fewer than four words are due, and offers the usual review', async () => {
    listDue.mockResolvedValue([at('review', AFFECT), at('new', KEEP_UP)])
    renderPage()

    expect(await screen.findByText('A story needs at least 4 words')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review the usual way' })).toHaveAttribute(
      'href',
      '/app/review',
    )
    expect(write).not.toHaveBeenCalled()
  })

  it('explains when Penny is unavailable, and offers to try again or review as usual', async () => {
    const user = userEvent.setup()
    write.mockRejectedValueOnce(new ApiError(503, 'The helper is not available right now.'))
    renderPage()

    expect(await screen.findByText('Penny can’t write a story right now')).toBeInTheDocument()
    expect(screen.getByText('The helper is not available right now.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review the usual way' })).toHaveAttribute(
      'href',
      '/app/review',
    )

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/Mai had a long/)).toBeInTheDocument()
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('says Penny is resting when the daily limit is reached, and offers only the usual review', async () => {
    write.mockRejectedValueOnce(
      new ApiError(
        429,
        'Penny has helped you a lot today and needs a rest. She will be back tomorrow.',
      ),
    )
    renderPage()

    expect(await screen.findByText('Penny is resting until tomorrow')).toBeInTheDocument()
    expect(screen.getByText(/needs a rest\. She will be back tomorrow\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review the usual way' })).toHaveAttribute(
      'href',
      '/app/review',
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })
})
