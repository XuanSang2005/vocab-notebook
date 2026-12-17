import { useEffect } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import { installFakeSpeech } from '../../test/fakeSpeech.ts'
import type { DueItem, MissedWord, QuizAnswer, ReviewResult } from '../../types/review.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { forgetDeliveries } from './progress.ts'
import { clearKeptReviews } from './resume.ts'
import { ReviewPage } from './ReviewPage.tsx'

// Replace the API with a fake `list`, but keep the real `ApiError` class: `useLoad` checks
// errors with `instanceof ApiError`.
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn() } }
})

vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))
vi.mock('../../api/reviews.ts', () => ({
  reviewsApi: { due: vi.fn(), summary: vi.fn(), record: vi.fn(), missed: vi.fn() },
}))
// Penny's kinds of question have their own tests (ReviewPage.penny.test.tsx): here she is
// not connected, so every word is asked with the app's own kinds.
vi.mock('../../api/agent.ts', () => ({
  AGENT_CONNECTED: false,
  practiceQuestions: vi.fn(),
  gradeSentence: vi.fn(),
}))
// The daily goal under the result has its own tests (GoalNote.test.tsx): here it stays loading.
vi.mock('../../api/progress.ts', () => ({ progressApi: { get: () => new Promise(() => {}) } }))

const listWords = vi.mocked(wordsApi.list)
const listTopics = vi.mocked(topicsApi.list)
const listDue = vi.mocked(reviewsApi.due)
const getSummary = vi.mocked(reviewsApi.summary)
const record = vi.mocked(reviewsApi.record)
const listMissed = vi.mocked(reviewsApi.missed)

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const TRIPS: Topic = {
  id: 't1',
  name: 'Trips',
  color: 'sky',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 2,
  createdAt: '2026-01-01T10:00:00.000Z',
}

function word(
  id: string,
  term: string,
  meaning: string,
  example: string | null,
  topicId: string | null = null,
): Word {
  return { id, term, meaning, example, tags: [], topicId, createdAt: '2026-01-01T10:00:00.000Z' }
}

/**
 * Six words, newest first, the way the API returns them. With the shuffles switched off (see
 * `beforeEach`) each is asked with a different kind of question, in this order:
 * pick the meaning, type the word, true or false, fill in the blank, pick the word, unscramble.
 */
const WORDS: Word[] = [
  word('w6', 'layover', 'A short stop between flights.', 'A six-hour layover in Doha.', 't1'),
  word('w5', 'giddy', 'Dizzy with happiness.', null),
  word('w4', 'wanderlust', 'A strong urge to travel.', 'My wanderlust never rests.', 't1'),
  word('w3', 'serendipity', 'A happy accident.', 'Meeting her was pure serendipity.'),
  word('w2', 'petrichor', 'The smell of rain on dry ground.', null),
  word('w1', 'ephemeral', 'Lasting a very short time.', null),
]

/** The words as GET /api/reviews/due sends them when none was reviewed yet: all new. */
const fresh = (words: Word[]): DueItem[] =>
  words.map((one) => ({ word: one, review: { due: null, state: 'new', reps: 0, lapses: 0 } }))

/** A word the server says is due again. */
const dueAgain = (one: Word): DueItem => ({
  word: one,
  review: { due: '2026-01-05T10:00:00.000Z', state: 'review', reps: 3, lapses: 0 },
})

/** Answers GET /api/reviews/due with `words`, all new, keeping a topic's words for `topic`. */
function serveDue(words: Word[]) {
  listDue.mockImplementation(async ({ topic } = {}) =>
    fresh(topic ? words.filter((one) => one.topicId === topic) : words),
  )
}

/** Every answer sent so far, in the order sent. */
const sentAnswers = (): QuizAnswer[] => record.mock.calls.flatMap(([answers]) => answers)

/** The history entry's state, as the page last left it (what a reload would find). */
let historyState: unknown = null
function StateProbe() {
  const { state } = useLocation()
  useEffect(() => {
    historyState = state
  }, [state])
  return null
}

/** A word's or a topic's page, as far as these tests need it: a way back. */
function WordPage() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Browser back
    </button>
  )
}

function renderAt(path: string | { pathname: string; search?: string; state: unknown }) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StateProbe />
      <Routes>
        <Route path="/app/review" element={<ReviewPage />} />
        <Route path="/app/words/:id" element={<WordPage />} />
        <Route path="/app/topics/:id" element={<WordPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** What the question on screen shows. Waits for it, so it also waits for the words to load. */
async function prompt() {
  return (await screen.findByRole('heading', { level: 2 })).textContent
}

/** The line that says how far the review is. */
const progress = () => screen.getByText(/correct$/)

const answers = () => within(screen.getByRole('list', { name: 'Answers' }))
const answerBox = () => screen.getByRole('textbox', { name: 'Your answer' })

/** Leaves an answered question. */
async function goOn(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: /^(Next|See the result)$/ }))
}

/** Answers the question on screen, which is about `term`, correctly, and goes on. */
async function answerRight(user: UserEvent, term: string) {
  const asked = WORDS.find((candidate) => candidate.term === term)!

  if (screen.queryByRole('textbox')) {
    await user.type(answerBox(), `${term}{Enter}`)
  } else if (screen.queryByRole('button', { name: 'True' })) {
    const truthful = screen.queryByText(asked.meaning) !== null
    await user.click(screen.getByRole('button', { name: truthful ? 'True' : 'False' }))
  } else {
    const right =
      answers().queryByRole('button', { name: asked.meaning }) ??
      answers().getByRole('button', { name: asked.term })
    await user.click(right)
  }
  expect(screen.getByText('Correct!')).toBeInTheDocument()
  await goOn(user)
}

/** Gives up on a question that is typed into, and goes on. */
async function giveUp(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'I don’t know' }))
  await goOn(user)
}

beforeEach(() => {
  forgetDeliveries()
  clearKeptReviews()
  historyState = null
  listWords.mockReset()
  listTopics.mockReset()
  listDue.mockReset()
  getSummary.mockReset()
  record.mockReset()
  listMissed.mockReset()
  // Nothing missed lately, unless a test says otherwise.
  listMissed.mockResolvedValue([])
  listWords.mockResolvedValue(WORDS)
  listTopics.mockResolvedValue([TRIPS])
  serveDue(WORDS)
  // Every word comes back in four days.
  record.mockImplementation(async (answers) =>
    [...new Set(answers.map((one) => one.wordId))].map((wordId): ReviewResult => ({
      wordId,
      due: new Date(Date.now() + 4 * DAY).toISOString(),
      state: 'review',
    })),
  )
  // Everything random goes through this. With this number a shuffle leaves the order as it
  // was, a true-or-false question shows a wrong meaning, and a pick takes the last candidate.
  vi.spyOn(Math, 'random').mockReturnValue(0.999)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('ReviewPage', () => {
  it('shows a loading state, then the first question', async () => {
    renderAt('/app/review')

    expect(screen.getByRole('status')).toHaveTextContent('Loading your words…')

    expect(await prompt()).toBe('layover')
    expect(screen.getByText('pick the meaning')).toBeInTheDocument()
    expect(screen.getByText('6 new words')).toBeInTheDocument()
    expect(progress()).toHaveTextContent('0 of 6 correct')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })

  it('keeps its heading for screen readers only, and has no link back when reviewing every word', async () => {
    renderAt('/app/review')
    await prompt()

    expect(screen.getByRole('heading', { level: 1, name: 'Review' })).toHaveClass('sr-only')
    expect(screen.queryByRole('link', { name: /topics|back/i })).not.toBeInTheDocument()
  })

  describe('pick the meaning', () => {
    it('offers four meanings and marks the right one when it is picked', async () => {
      const user = userEvent.setup()
      renderAt('/app/review')
      await prompt()

      expect(
        answers()
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual([
        'A short stop between flights.',
        'Dizzy with happiness.',
        'A strong urge to travel.',
        'A happy accident.',
      ])
      expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()

      await user.click(answers().getByRole('button', { name: 'A short stop between flights.' }))

      expect(screen.getByText('Correct!')).toBeInTheDocument()
      expect(
        answers().getByRole('button', {
          name: /^A short stop between flights\.\s*\(right answer\)$/,
        }),
      ).toBeDisabled()
      // The word in full, example included.
      expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent(
        'layoverA short stop between flights.A six-hour layover in Doha.',
      )
      expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus()
    })

    it('is booed by the crowd of mascots after a wrong pick, not after a right one', async () => {
      const user = userEvent.setup()
      renderAt('/app/review')
      await prompt()
      expect(screen.queryByText('BOOOO!')).not.toBeInTheDocument()

      await user.click(answers().getByRole('button', { name: 'Dizzy with happiness.' }))
      // Decoration only: the card itself says "Not quite".
      expect(screen.getByText('BOOOO!').closest('[aria-hidden="true"]')).toBe(
        screen.getByTestId('boo-crowd'),
      )

      // The next question starts without the crowd, and a right answer does not bring it.
      await goOn(user)
      expect(screen.queryByText('BOOOO!')).not.toBeInTheDocument()
      await user.type(answerBox(), 'giddy{Enter}')
      expect(screen.getByText('Correct!')).toBeInTheDocument()
      expect(screen.queryByText('BOOOO!')).not.toBeInTheDocument()
    })

    it('marks a wrong pick and still shows the right answer', async () => {
      const user = userEvent.setup()
      renderAt('/app/review')
      await prompt()

      await user.click(answers().getByRole('button', { name: 'Dizzy with happiness.' }))

      expect(screen.getByText('Not quite')).toBeInTheDocument()
      expect(
        answers().getByRole('button', { name: /^Dizzy with happiness\.\s*\(your answer\)$/ }),
      ).toBeDisabled()
      expect(
        answers().getByRole('button', {
          name: /^A short stop between flights\.\s*\(right answer\)$/,
        }),
      ).toBeInTheDocument()
    })
  })

  describe('type the word', () => {
    async function reachIt(user: UserEvent) {
      renderAt('/app/review')
      await prompt()
      await answerRight(user, 'layover')
      expect(await prompt()).toBe('Dizzy with happiness.')
      expect(screen.getByText('type the word')).toBeInTheDocument()
    }

    it('starts with the focus in the answer box and the progress moved on', async () => {
      const user = userEvent.setup()
      await reachIt(user)

      expect(answerBox()).toHaveFocus()
      expect(answerBox()).toHaveValue('')
      expect(progress()).toHaveTextContent('1 of 6 correct')
      // Nothing to check yet.
      expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled()
    })

    it('accepts the word whatever its case and spacing', async () => {
      const user = userEvent.setup()
      await reachIt(user)

      await user.type(answerBox(), '  GIDDY {Enter}')

      expect(screen.getByText('Correct!')).toBeInTheDocument()
      expect(answerBox()).toHaveAttribute('readonly')
      expect(screen.queryByRole('button', { name: 'Check' })).not.toBeInTheDocument()
    })

    it('marks a wrong word and shows the right one', async () => {
      const user = userEvent.setup()
      await reachIt(user)

      await user.type(answerBox(), 'dizzy')
      await user.click(screen.getByRole('button', { name: 'Check' }))

      expect(screen.getByText('Not quite')).toBeInTheDocument()
      expect(answerBox()).toBeInvalid()
      expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent('giddy')
    })

    it('shows the answer on "I don’t know", and counts the word as missed', async () => {
      const user = userEvent.setup()
      await reachIt(user)

      await user.click(screen.getByRole('button', { name: 'I don’t know' }))
      expect(screen.getByText('Here is the answer')).toBeInTheDocument()
      // Giving up is not booed.
      expect(screen.queryByText('BOOOO!')).not.toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent('giddy')

      await goOn(user)
      expect(progress()).toHaveTextContent('1 of 6 correct')
    })
  })

  it('asks true or false about a word and a meaning', async () => {
    const user = userEvent.setup()
    renderAt('/app/review')
    await prompt()
    await answerRight(user, 'layover')
    await answerRight(user, 'giddy')

    expect(await prompt()).toBe('wanderlust')
    expect(screen.getByText('true or false?')).toBeInTheDocument()
    // Another word's meaning, so the pair is false.
    expect(screen.getByText('Lasting a very short time.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'True' }))

    expect(screen.getByText('Not quite')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^True\s*\(your answer\)$/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^False\s*\(right answer\)$/ })).toBeDisabled()
    expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent(
      'A strong urge to travel.',
    )
  })

  it('asks to fill the blank left in the example, with the meaning as a hint', async () => {
    const user = userEvent.setup()
    renderAt('/app/review')
    await prompt()
    await answerRight(user, 'layover')
    await answerRight(user, 'giddy')
    await answerRight(user, 'wanderlust')

    expect(await prompt()).toBe('Meeting her was pure blank.')
    expect(screen.getByText('fill in the blank')).toBeInTheDocument()
    expect(screen.getByText('A happy accident.')).toBeInTheDocument()

    await user.type(answerBox(), 'Serendipity{Enter}')
    expect(screen.getByText('Correct!')).toBeInTheDocument()
  })

  it('asks to pick the word for a meaning', async () => {
    const user = userEvent.setup()
    renderAt('/app/review')
    await prompt()
    for (const term of ['layover', 'giddy', 'wanderlust', 'serendipity']) {
      await answerRight(user, term)
    }

    expect(await prompt()).toBe('The smell of rain on dry ground.')
    expect(screen.getByText('pick the word')).toBeInTheDocument()
    expect(
      answers()
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['petrichor', 'layover', 'giddy', 'wanderlust'])

    await user.click(answers().getByRole('button', { name: 'petrichor' }))
    expect(screen.getByText('Correct!')).toBeInTheDocument()
  })

  it('asks to unscramble the letters of a word, then sums up', async () => {
    const user = userEvent.setup()
    renderAt('/app/review')
    await prompt()
    for (const term of ['layover', 'giddy', 'wanderlust', 'serendipity', 'petrichor']) {
      await answerRight(user, term)
    }

    expect(await prompt()).toBe('Lasting a very short time.')
    expect(screen.getByText('unscramble the letters')).toBeInTheDocument()
    expect(screen.getByText('Letters: p h e m e r a l e')).toBeInTheDocument()

    await user.type(answerBox(), 'ephemeral{Enter}')
    expect(screen.getByText('Correct!')).toBeInTheDocument()

    // The last question, answered right: the review is over.
    await user.click(screen.getByRole('button', { name: 'See the result' }))

    const summary = screen.getByRole('heading', { level: 2, name: 'You got all 6 words right' })
    expect(summary).toHaveFocus()
    expect(screen.getByText('Not one wrong answer.')).toBeInTheDocument()
    expect(progress()).toHaveTextContent('6 of 6 correct')
  })

  it('asks a missed word again after the others, with another kind of question', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 3))
    serveDue(WORDS.slice(0, 3))
    // A word answered wrongly comes back in ten minutes, the others in four days.
    record.mockImplementation(async (answers) =>
      [...new Set(answers.map((one) => one.wordId))].map((wordId) => {
        const missed = answers.some((one) => one.wordId === wordId && !one.correct)
        return {
          wordId,
          due: new Date(Date.now() + (missed ? 10 * MINUTE : 4 * DAY)).toISOString(),
          state: missed ? ('relearning' as const) : ('review' as const),
        }
      }),
    )
    renderAt('/app/review')
    await prompt()

    // layover, missed: it will come back as "type the word".
    await user.click(answers().getByRole('button', { name: 'Dizzy with happiness.' }))
    await goOn(user)
    expect(progress()).toHaveTextContent('0 of 3 correct')

    await answerRight(user, 'giddy')
    await answerRight(user, 'wanderlust')

    expect(await prompt()).toBe('A short stop between flights.')
    expect(screen.getByText('type the word')).toBeInTheDocument()
    expect(progress()).toHaveTextContent('2 of 3 correct')

    // Missed again: the only word left comes straight back, as a fresh question.
    await giveUp(user)
    expect(await prompt()).toBe('layover')
    expect(screen.getByText('true or false?')).toBeInTheDocument()

    await answerRight(user, 'layover')

    expect(
      screen.getByRole('heading', { level: 2, name: '2 of 3 words right the first time' }),
    ).toHaveFocus()
    const missed = within(screen.getByRole('list', { name: 'This one took more than one try:' }))
    expect(missed.getAllByRole('listitem')).toHaveLength(1)
    expect(missed.getByRole('link', { name: /layover/ })).toHaveAttribute('href', '/app/words/w6')
    // When the words come back, as the server said on saving the answers.
    expect(await missed.findByText('again in 10 min')).toBeInTheDocument()
    expect(screen.getByText('The others come back in 4 days.')).toBeInTheDocument()
  })

  it('can practise only the missed words, or start the whole review again', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 3))
    serveDue(WORDS.slice(0, 3))
    renderAt('/app/review')
    await prompt()

    await answerRight(user, 'layover')
    await giveUp(user) // giddy
    await answerRight(user, 'wanderlust')
    await answerRight(user, 'giddy')

    await user.click(screen.getByRole('button', { name: 'Practise that word' }))
    expect(await prompt()).toBe('giddy')
    expect(progress()).toHaveTextContent('0 of 1 correct')

    await answerRight(user, 'giddy')
    expect(screen.getByRole('heading', { level: 2, name: 'You got it right' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Practise/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Start again' }))
    expect(await prompt()).toBe('layover')
    expect(progress()).toHaveTextContent('0 of 3 correct')
  })

  it('still tests a notebook with one word, by asking to type it', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue([WORDS[1]!])
    serveDue([WORDS[1]!])
    renderAt('/app/review')

    expect(await prompt()).toBe('Dizzy with happiness.')
    expect(screen.getByText('1 new word')).toBeInTheDocument()

    await user.type(answerBox(), 'giddy{Enter}')
    await user.click(screen.getByRole('button', { name: 'See the result' }))
    expect(screen.getByRole('heading', { level: 2, name: 'You got it right' })).toBeInTheDocument()
  })

  it('comes back to the result after opening a missed word and going back', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 3))
    serveDue(WORDS.slice(0, 3))
    renderAt('/app/review')
    await prompt()

    await answerRight(user, 'layover')
    await giveUp(user) // giddy
    await answerRight(user, 'wanderlust')
    await answerRight(user, 'giddy')
    const result = '2 of 3 words right the first time'
    expect(screen.getByRole('heading', { level: 2, name: result })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /giddy/ }))
    await user.click(screen.getByRole('button', { name: 'Browser back' }))

    expect(await screen.findByRole('heading', { level: 2, name: result })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Practise that word' })).toBeInTheDocument()
    expect(progress()).toHaveTextContent('3 of 3 correct')
  })

  it('carries on with an unfinished review on a new visit, without sending its answers again', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 3))
    serveDue(WORDS.slice(0, 3))
    const view = renderAt('/app/review')
    await prompt()
    await answerRight(user, 'layover')
    await giveUp(user) // giddy
    expect(progress()).toHaveTextContent('1 of 3 correct')

    // Coming back through the top bar opens a new history entry, which holds no review: the
    // tab kept it. The server, told about the answers on leaving, has layover resting by now.
    view.unmount()
    await waitFor(() => expect(sentAnswers()).toHaveLength(2))
    serveDue(WORDS.slice(1, 3))
    renderAt('/app/review')

    expect(await prompt()).toBe('wanderlust')
    expect(progress()).toHaveTextContent('1 of 3 correct')
    await answerRight(user, 'wanderlust')
    await answerRight(user, 'giddy')
    expect(
      screen.getByRole('heading', { level: 2, name: '2 of 3 words right the first time' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(sentAnswers()).toHaveLength(4))
    expect(sentAnswers().map((one) => one.wordId)).toEqual(['w6', 'w5', 'w4', 'w5'])
  })

  it('starts a new review on a new visit once the last one is over', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 2))
    serveDue(WORDS.slice(0, 2))
    const view = renderAt('/app/review')
    await prompt()
    await answerRight(user, 'layover')
    await answerRight(user, 'giddy')
    expect(
      screen.getByRole('heading', { level: 2, name: 'You got all 2 words right' }),
    ).toBeVisible()

    view.unmount()
    serveDue(WORDS.slice(2, 4))
    renderAt('/app/review')

    expect(await prompt()).toBe('wanderlust')
    expect(progress()).toHaveTextContent('0 of 2 correct')
  })

  it('keeps an unfinished review of one topic apart from the others', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS)
    const view = renderAt('/app/review?topic=t1')
    expect(await prompt()).toBe('layover')
    await answerRight(user, 'layover')
    view.unmount()

    // Every word: a review of its own, from the start.
    const all = renderAt('/app/review')
    expect(await prompt()).toBe('layover')
    expect(progress()).toHaveTextContent('0 of 6 correct')
    all.unmount()

    // The topic again: where it was left, at wanderlust (asked by its meaning).
    renderAt('/app/review?topic=t1')
    expect(await prompt()).toBe('A strong urge to travel.')
    expect(progress()).toHaveTextContent('1 of 2 correct')
  })

  it('does not carry on with a review left long ago', async () => {
    const user = userEvent.setup()
    listWords.mockResolvedValue(WORDS.slice(0, 3))
    serveDue(WORDS.slice(0, 3))
    const view = renderAt('/app/review')
    await prompt()
    await answerRight(user, 'layover')
    view.unmount()

    const later = Date.now() + 13 * 60 * MINUTE
    vi.spyOn(Date, 'now').mockReturnValue(later)
    renderAt('/app/review')

    expect(await prompt()).toBe('layover')
    expect(progress()).toHaveTextContent('0 of 3 correct')
  })

  it('tests one topic when the address names it, and links back to it', async () => {
    const user = userEvent.setup()
    renderAt('/app/review?topic=t1')

    expect(await prompt()).toBe('layover')
    expect(listDue).toHaveBeenCalledWith({ topic: 't1' })
    expect(screen.getByText('Trips: 2 new words')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Trips' })).toHaveAttribute(
      'href',
      '/app/topics/t1',
    )

    // The wrong answers may come from the rest of the notebook.
    expect(answers().getByRole('button', { name: 'Dizzy with happiness.' })).toBeInTheDocument()

    await answerRight(user, 'layover')
    expect(await prompt()).toBe('A strong urge to travel.')
  })

  it('tests the words without a topic at ?topic=unsorted', async () => {
    renderAt('/app/review?topic=unsorted')

    expect(await prompt()).toBe('giddy')
    // The server knows topics, not "unsorted": the page asks for more and keeps those.
    expect(listDue).toHaveBeenCalledWith({ limit: 100 })
    expect(screen.getByText('Unsorted: 4 new words')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Unsorted' })).toHaveAttribute(
      'href',
      '/app/topics/unsorted',
    )
  })

  it('says there is nothing to review when the notebook has no words', async () => {
    listWords.mockResolvedValue([])
    serveDue([])
    renderAt('/app/review')

    expect(await prompt()).toBe('Nothing to review yet')
    expect(screen.getByRole('link', { name: 'Go to your topics' })).toHaveAttribute('href', '/app')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('shows why the words did not load and tries again on request', async () => {
    listWords.mockRejectedValueOnce(new ApiError(500, 'The server is having a bad day.'))
    const user = userEvent.setup()
    renderAt('/app/review')

    expect(await screen.findByRole('alert')).toHaveTextContent('The server is having a bad day.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await prompt()).toBe('layover')
  })

  it('asks the words the server says are due, in its order, and counts them', async () => {
    listDue.mockResolvedValue([dueAgain(WORDS[3]!), dueAgain(WORDS[1]!), ...fresh([WORDS[0]!])])
    renderAt('/app/review')

    expect(await prompt()).toBe('serendipity')
    expect(listDue).toHaveBeenCalledWith({})
    expect(screen.getByText('2 words due now · 1 new')).toBeInTheDocument()
    expect(progress()).toHaveTextContent('0 of 3 correct')
  })

  describe('saving the answers', () => {
    it('sends a few answers at a time, each with its kind and time, and the rest at the end', async () => {
      let clock = Date.parse('2026-03-01T09:00:00.000Z')
      vi.spyOn(Date, 'now').mockImplementation(() => clock)
      const user = userEvent.setup()
      renderAt('/app/review')
      await prompt()

      clock += 3_000 // thinks for three seconds
      await answerRight(user, 'layover')
      clock += 2_000
      await answerRight(user, 'giddy')
      await answerRight(user, 'wanderlust')
      await answerRight(user, 'serendipity')
      expect(record).not.toHaveBeenCalled()

      // The fifth answer: the first batch goes.
      await answerRight(user, 'petrichor')
      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      const batch = record.mock.calls[0]![0]
      expect(batch.map((one) => one.wordId)).toEqual(['w6', 'w5', 'w4', 'w3', 'w2'])
      expect(batch[0]).toEqual({
        wordId: 'w6',
        kind: 'choose-meaning',
        correct: true,
        ms: 3_000,
        answeredAt: '2026-03-01T09:00:03.000Z',
      })
      expect(batch[1]).toMatchObject({ wordId: 'w5', kind: 'type-term', ms: 2_000 })

      // The last answer goes at the end, and the summary says when the words come back.
      await answerRight(user, 'ephemeral')
      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      expect(record.mock.calls[1]![0]).toMatchObject([
        { wordId: 'w1', kind: 'unscramble', correct: true },
      ])
      expect(await screen.findByText('They come back in 4 days.')).toBeInTheDocument()
    })

    it('sends a wrong answer as not correct', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS.slice(0, 1))
      serveDue(WORDS.slice(0, 1))
      renderAt('/app/review')
      await prompt()

      await giveUp(user)
      await answerRight(user, 'layover')

      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      expect(sentAnswers()).toMatchObject([
        { wordId: 'w6', kind: 'type-term', correct: false },
        { wordId: 'w6', correct: true },
      ])
    })

    it('counts a small spelling slip as right, and sends it as a typo', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS.slice(0, 1))
      serveDue(WORDS.slice(0, 1))
      renderAt('/app/review')
      await prompt()

      await user.type(answerBox(), 'layovr{Enter}')
      expect(screen.getByText('Almost! Watch the spelling:')).toBeInTheDocument()
      await goOn(user)

      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      expect(sentAnswers()).toMatchObject([
        { wordId: 'w6', kind: 'type-term', correct: true, typo: true },
      ])
      // Not missed: the review is over after one answer.
      expect(screen.getByRole('heading', { name: 'You got it right' })).toBeInTheDocument()
    })

    it('does not send an answer twice after leaving mid-review and coming Back', async () => {
      const user = userEvent.setup()
      renderAt('/app/review?topic=t1')
      await prompt()
      await answerRight(user, 'layover')
      expect(record).not.toHaveBeenCalled()

      // Leaving the review sends what was answered.
      await user.click(screen.getByRole('link', { name: 'Back to Trips' }))
      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      expect(sentAnswers()).toMatchObject([{ wordId: 'w6' }])

      // Back: the same review, and the answer is not sent again.
      await user.click(screen.getByRole('button', { name: 'Browser back' }))
      expect(await prompt()).toBe('A strong urge to travel.')
      expect(progress()).toHaveTextContent('1 of 2 correct')

      await answerRight(user, 'wanderlust')
      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      expect(record.mock.calls[1]![0]).toMatchObject([{ wordId: 'w4' }])
      expect(sentAnswers()).toHaveLength(2)
    })

    it('does not send an answer twice after Back from a word on the summary', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS.slice(0, 3))
      serveDue(WORDS.slice(0, 3))
      renderAt('/app/review')
      await prompt()
      await answerRight(user, 'layover')
      await giveUp(user) // giddy
      await answerRight(user, 'wanderlust')
      await answerRight(user, 'giddy')
      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      expect(sentAnswers()).toHaveLength(4)

      await user.click(screen.getByRole('link', { name: /giddy/ }))
      await user.click(screen.getByRole('button', { name: 'Browser back' }))

      expect(await screen.findByRole('button', { name: 'Practise that word' })).toBeInTheDocument()
      expect(await screen.findByText('again in 4 days')).toBeInTheDocument()
      expect(record).toHaveBeenCalledTimes(1)
    })

    it('sends what is left when the page is closed, and not again after a reload', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(WORDS.slice(0, 3))
      serveDue(WORDS.slice(0, 3))
      const view = renderAt('/app/review')
      await prompt()
      await answerRight(user, 'layover')

      fireEvent(window, new Event('pagehide'))
      expect(record).toHaveBeenCalledTimes(1)
      expect(sentAnswers()).toMatchObject([{ wordId: 'w6', correct: true }])
      // Written down in the history entry at once, before the request returns.
      const kept = historyState as { review: { answers: { sent: boolean }[] } }
      expect(kept.review.answers.map((one) => one.sent)).toEqual([true])

      // Reload: the tab forgets everything but the history entry.
      view.unmount()
      forgetDeliveries()
      renderAt({ pathname: '/app/review', state: kept })

      expect(await prompt()).toBe('Dizzy with happiness.')
      expect(progress()).toHaveTextContent('1 of 3 correct')
      await answerRight(user, 'giddy')
      await answerRight(user, 'wanderlust')

      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      expect(record.mock.calls[1]![0].map((one) => one.wordId)).toEqual(['w5', 'w4'])
    })

    it('sends answers again after a reload when they had not been saved', async () => {
      const user = userEvent.setup()
      record.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
      listWords.mockResolvedValue(WORDS.slice(0, 1))
      serveDue(WORDS.slice(0, 1))
      const view = renderAt('/app/review')
      await prompt()
      await answerRight(user, 'layover')
      expect(await screen.findByText(/Couldn’t save your progress/)).toBeInTheDocument()
      // The history entry is written by an effect just after the message is drawn; on a busy
      // machine it can still hold the answer as sent. Wait until it says unsent.
      await waitFor(() => {
        const entry = historyState as { review: { answers: { sent: boolean }[] } } | null
        expect(entry?.review.answers.map((one) => one.sent)).toEqual([false])
      })
      const kept = historyState

      view.unmount()
      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      forgetDeliveries()
      record.mockClear()
      renderAt({ pathname: '/app/review', state: kept })

      // The entry still says unsent (the retry on leaving came after it was kept).
      await screen.findByRole('heading', { level: 2, name: 'You got it right' })
      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
      expect(sentAnswers()).toMatchObject([{ wordId: 'w6' }])
    })

    it('says quietly when the answers could not be saved, and tries again on request', async () => {
      const user = userEvent.setup()
      record.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
      listWords.mockResolvedValue(WORDS.slice(0, 3))
      serveDue(WORDS.slice(0, 3))
      renderAt('/app/review')
      await prompt()
      for (const term of ['layover', 'giddy', 'wanderlust']) await answerRight(user, term)

      expect(await screen.findByText(/Couldn’t save your progress/)).toBeInTheDocument()
      // The result is shown all the same.
      expect(
        screen.getByRole('heading', { level: 2, name: 'You got all 3 words right' }),
      ).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Retry' }))
      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      expect(record.mock.calls[1]![0]).toEqual(record.mock.calls[0]![0])
      expect(await screen.findByText('They come back in 4 days.')).toBeInTheDocument()
      expect(screen.queryByText(/Couldn’t save your progress/)).not.toBeInTheDocument()
    })

    it('tries again with the next answer after a failure', async () => {
      const user = userEvent.setup()
      record.mockRejectedValueOnce(new ApiError(500, 'Something went wrong on our side.'))
      renderAt('/app/review')
      await prompt()
      for (const term of ['layover', 'giddy', 'wanderlust', 'serendipity', 'petrichor']) {
        await answerRight(user, term)
      }
      expect(await screen.findByText(/Couldn’t save your progress/)).toBeInTheDocument()

      await answerRight(user, 'ephemeral')
      await waitFor(() => expect(record).toHaveBeenCalledTimes(2))
      expect(record.mock.calls[1]![0]).toHaveLength(6)
      await waitFor(() =>
        expect(screen.queryByText(/Couldn’t save your progress/)).not.toBeInTheDocument(),
      )
    })
  })

  describe('when nothing is due', () => {
    it('says so, with the time of the next review, and offers a practice round', async () => {
      const user = userEvent.setup()
      listDue.mockResolvedValue([])
      getSummary.mockResolvedValue({
        dueNow: 0,
        dueToday: 0,
        newCount: 0,
        reviewedToday: 6,
        nextDueAt: new Date(Date.now() + 3 * 60 * MINUTE + 5_000).toISOString(),
      })
      renderAt('/app/review')

      expect(await prompt()).toBe('Nothing to review right now')
      expect(await screen.findByText(/Next review in 3 hours\./)).toBeInTheDocument()
      expect(getSummary).toHaveBeenCalledWith(undefined)

      await user.click(screen.getByRole('button', { name: 'Practise anyway' }))
      expect(await prompt()).toBe('layover')
      expect(screen.getByText('Practice: 6 words in your notebook')).toBeInTheDocument()

      // Practice answers are saved too.
      for (const term of ['layover', 'giddy', 'wanderlust', 'serendipity', 'petrichor']) {
        await answerRight(user, term)
      }
      await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    })

    it('asks about the topic of the address, and practises its words', async () => {
      const user = userEvent.setup()
      listDue.mockResolvedValue([])
      getSummary.mockResolvedValue({
        dueNow: 0,
        dueToday: 0,
        newCount: 0,
        reviewedToday: 0,
        nextDueAt: new Date(Date.now() + 4 * DAY).toISOString(),
      })
      renderAt('/app/review?topic=t1')

      expect(await screen.findByText(/Next review in 4 days\./)).toBeInTheDocument()
      expect(getSummary).toHaveBeenCalledWith('t1')

      await user.click(screen.getByRole('button', { name: 'Practise anyway' }))
      expect(await prompt()).toBe('layover')
      expect(screen.getByText('Practice: 2 words in Trips')).toBeInTheDocument()
    })

    it('still offers practice when the next review time does not load', async () => {
      listDue.mockResolvedValue([])
      getSummary.mockRejectedValue(new ApiError(500, 'Something went wrong on our side.'))
      renderAt('/app/review')

      expect(await prompt()).toBe('Nothing to review right now')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Practise anyway' })).toBeInTheDocument()
    })
  })

  describe('type the word you hear', () => {
    const SEVEN = [...WORDS, word('w7', 'zeal', 'Great energy.', null)]
    const SIX = ['layover', 'giddy', 'wanderlust', 'serendipity', 'petrichor', 'ephemeral']

    it('reads the word aloud without showing it, and marks what is typed', async () => {
      const speech = installFakeSpeech()
      const user = userEvent.setup()
      listWords.mockResolvedValue(SEVEN)
      serveDue(SEVEN)
      renderAt('/app/review')
      await prompt()
      for (const term of SIX) await answerRight(user, term)

      expect(await prompt()).toBe('What word do you hear?')
      expect(screen.getByText('listen and type')).toBeInTheDocument()
      expect(speech.last()?.text).toBe('zeal')
      // Neither the word nor its meaning is on the card yet.
      expect(screen.queryByText(/zeal/i)).not.toBeInTheDocument()
      expect(screen.queryByText('Great energy.')).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Play slowly' }))
      expect(speech.last()).toMatchObject({ text: 'zeal', rate: 0.7 })
      await user.click(screen.getByRole('button', { name: 'Play the word' }))
      expect(speech.last()).toMatchObject({ text: 'zeal', rate: 1 })

      await user.type(answerBox(), ' Zeal {Enter}')
      expect(screen.getByText('Correct!')).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'The word' })).toHaveTextContent('zealGreat energy.')

      const cancels = speech.synth.cancel.mock.calls.length
      await user.click(screen.getByRole('button', { name: 'See the result' }))
      // Moving on stops the reading.
      expect(speech.synth.cancel.mock.calls.length).toBeGreaterThan(cancels)
      await waitFor(() =>
        expect(sentAnswers().at(-1)).toMatchObject({
          wordId: 'w7',
          kind: 'listen-type',
          correct: true,
        }),
      )
    })

    it('is never asked where the browser cannot speak', async () => {
      const user = userEvent.setup()
      listWords.mockResolvedValue(SEVEN)
      serveDue(SEVEN)
      renderAt('/app/review')
      await prompt()
      for (const term of SIX) await answerRight(user, term)

      // The kinds start over instead.
      expect(await prompt()).toBe('zeal')
      expect(screen.getByText('pick the meaning')).toBeInTheDocument()
    })
  })
})

describe('ReviewPage, the words missed lately', () => {
  /** A word as GET /api/reviews/missed sends it. */
  const missedEntry = (one: Word, misses: number): MissedWord => ({
    word: one,
    review: { due: '2026-01-05T10:00:00.000Z', state: 'relearning', reps: 4, lapses: 1 },
    misses,
    lastMissedAt: '2026-01-04T10:00:00.000Z',
  })

  it('reviews the words missed in the period of the address', async () => {
    const user = userEvent.setup()
    listMissed.mockResolvedValue([missedEntry(WORDS[0]!, 3), missedEntry(WORDS[1]!, 1)])
    renderAt('/app/review?missed=7')

    expect(await prompt()).toBe('layover')
    expect(listMissed).toHaveBeenCalledWith({ days: 7, topic: undefined })
    expect(listDue).not.toHaveBeenCalled()
    expect(screen.getByText('Missed in the last 7 days: 2 words')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to missed words' })).toHaveAttribute(
      'href',
      '/app/review/missed',
    )

    await answerRight(user, 'layover')
    await answerRight(user, 'giddy')
    await waitFor(() => expect(sentAnswers()).toHaveLength(2))
    // A review of missed words does not offer itself again at the end.
    expect(screen.queryByText(/You missed/)).not.toBeInTheDocument()
  })

  it('asks for one topic’s missed words, and says how many of them it asks', async () => {
    const many = Array.from({ length: 25 }, (_, index) =>
      missedEntry(word(`m${index}`, `term${index}`, `meaning ${index}`, null, 't1'), 1),
    )
    listWords.mockResolvedValue([...WORDS, ...many.map((entry) => entry.word)])
    listMissed.mockResolvedValue(many)
    renderAt('/app/review?missed=30&topic=t1')

    await prompt()
    expect(listMissed).toHaveBeenCalledWith({ days: 30, topic: 't1' })
    expect(screen.getByText('Trips: Missed in the last 30 days: 20 of 25')).toBeInTheDocument()
  })

  it('says so when nothing was missed', async () => {
    renderAt('/app/review?missed=7')

    expect(await prompt()).toBe('No missed words')
    expect(
      screen.getByText('You answered every word in your notebook right in the last 7 days.'),
    ).toBeInTheDocument()
  })

  it('treats a period it cannot read as an ordinary review', async () => {
    renderAt('/app/review?missed=forever')

    expect(await prompt()).toBe('layover')
    expect(listDue).toHaveBeenCalled()
    expect(screen.getByText('6 new words')).toBeInTheDocument()
  })

  it('offers the missed words when everything is caught up', async () => {
    listDue.mockResolvedValue([])
    getSummary.mockResolvedValue({
      dueNow: 0,
      dueToday: 0,
      newCount: 0,
      reviewedToday: 0,
      nextDueAt: null,
    })
    listMissed.mockResolvedValue([missedEntry(WORDS[0]!, 2)])
    renderAt('/app/review?topic=t1')

    expect(await screen.findByText('You missed 1 word in the last 7 days.')).toBeInTheDocument()
    expect(listMissed).toHaveBeenCalledWith({ days: 7, topic: 't1' })
    expect(screen.getByRole('link', { name: 'Review it' })).toHaveAttribute(
      'href',
      '/app/review?missed=7&topic=t1',
    )
    expect(screen.getByRole('link', { name: 'See the list' })).toHaveAttribute(
      'href',
      '/app/review/missed',
    )
  })

  it('offers the missed words on the result, once the answers are saved', async () => {
    const user = userEvent.setup()
    serveDue([WORDS[0]!])
    listMissed.mockResolvedValue([missedEntry(WORDS[3]!, 1), missedEntry(WORDS[4]!, 2)])
    renderAt('/app/review')

    expect(await prompt()).toBe('layover')
    await answerRight(user, 'layover')

    expect(await screen.findByText('You missed 2 words in the last 7 days.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Review them' })).toHaveAttribute(
      'href',
      '/app/review?missed=7',
    )
    // Asked only once the answers were saved, so the count includes them.
    expect(record).toHaveBeenCalledTimes(1)
    expect(listMissed).toHaveBeenCalledTimes(1)
  })
})
