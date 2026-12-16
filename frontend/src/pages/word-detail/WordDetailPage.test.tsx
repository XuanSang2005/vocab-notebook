import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import { paths } from '../../routes.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { WordDetailPage } from './WordDetailPage.tsx'

// Replace the API calls with fakes, but keep the real ApiError so `instanceof` still works.
vi.mock('../../api/words.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...real, wordsApi: { get: vi.fn(), remove: vi.fn() } }
})

vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))

const getWord = vi.mocked(wordsApi.get)
const removeWord = vi.mocked(wordsApi.remove)
const listTopics = vi.mocked(topicsApi.list)

/** The topic the test word belongs to. */
const NATURE: Topic = {
  id: 't1',
  name: 'Nature',
  color: 'mint',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 1,
  createdAt: '2026-01-01T10:00:00.000Z',
}

const petrichor: Word = {
  id: 'w1',
  term: 'petrichor',
  meaning: 'The smell of rain on dry earth.',
  example: 'The whole street smelled of petrichor.',
  tags: ['nature', 'weather'],
  topicId: 't1',
  // Midday in the machine's own time zone, so the date reads 12 Dec wherever the tests run.
  createdAt: new Date(2026, 11, 12, 12).toISOString(),
}

/** A promise the test settles by hand, to look at the page while a request is in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Shows the word page at /app/words/w1, with stand-ins for the pages it links to. */
function renderWordPage() {
  return render(
    <MemoryRouter initialEntries={[paths.word('w1')]}>
      <Routes>
        <Route path={paths.word(':id')} element={<WordDetailPage />} />
        <Route path={paths.notebook} element={<p>The notebook list</p>} />
        <Route path={paths.topic(':id')} element={<p>The topic page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Shows the page with the word loaded and the delete confirmation open. */
async function openConfirmation() {
  getWord.mockResolvedValue(petrichor)
  const user = userEvent.setup()
  renderWordPage()
  await user.click(await screen.findByRole('button', { name: 'Delete' }))
  const confirmation = screen.getByRole('group', { name: /delete this word/i })
  return { user, confirmation }
}

beforeEach(() => {
  vi.resetAllMocks()
  listTopics.mockResolvedValue([NATURE])
})

describe('WordDetailPage', () => {
  it('shows a skeleton while loading, then the word', async () => {
    const request = deferred<Word>()
    getWord.mockReturnValue(request.promise)
    renderWordPage()

    expect(screen.getByRole('status')).toHaveTextContent(/loading word/i)
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(getWord).toHaveBeenCalledWith('w1')

    request.resolve(petrichor)

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('petrichor')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByText('The smell of rain on dry earth.')).toBeInTheDocument()
    // The example is set apart by its colour, in the same plain type as the meaning.
    const example = screen.getByText('The whole street smelled of petrichor.')
    expect(example).toHaveClass('text-grape')
    expect(example).not.toHaveClass('font-hand')
    expect(screen.getByText(/^Added/)).toHaveTextContent('Added 12 Dec 2026')
    // The way back is the word's topic, named once the topics have loaded.
    expect(await screen.findByRole('link', { name: 'Back to Nature' })).toHaveAttribute(
      'href',
      '/app/topics/t1',
    )
    expect(screen.getByRole('link', { name: /^Topic:\s*Nature$/ })).toHaveAttribute(
      'href',
      '/app/topics/t1',
    )
  })

  it('shows a word that has no example and no tags', async () => {
    getWord.mockResolvedValue({ ...petrichor, example: null, tags: [] })
    renderWordPage()

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('petrichor')
    expect(screen.getByText('The smell of rain on dry earth.')).toBeInTheDocument()
    expect(screen.queryByText(/smelled of petrichor/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Tags' })).not.toBeInTheDocument()
  })

  it('shows how the word is said and its part of speech, under the term', async () => {
    getWord.mockResolvedValue({ ...petrichor, ipa: '/ˈpet.rɪ.kɔːr/', partOfSpeech: 'noun' })
    renderWordPage()

    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText('/ˈpet.rɪ.kɔːr/').parentElement).toHaveTextContent(
      'Pronunciation: /ˈpet.rɪ.kɔːr/',
    )
    expect(screen.getByText('noun')).toHaveTextContent('Part of speech: noun')
  })

  it('leaves out the pronunciation line when the word has neither', async () => {
    getWord.mockResolvedValue({ ...petrichor, ipa: null, partOfSpeech: null })
    renderWordPage()

    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/pronunciation:/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/part of speech:/i)).not.toBeInTheDocument()
  })

  it('highlights the key words of a phrase in its term, and names them', async () => {
    getWord.mockResolvedValue({
      ...petrichor,
      term: 'meet hygiene standards',
      focus: 'meet',
    })
    renderWordPage()

    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('meet hygiene standards')
    expect(within(heading).getByText('meet').tagName).toBe('MARK')
    expect(screen.getByText(/^Key words:/)).toHaveTextContent('Key words: meet')
  })

  it('shows the learner’s notes, keeping their line breaks', async () => {
    getWord.mockResolvedValue({ ...petrichor, notes: 'Greek: petra + ichor.\nFrom a podcast.' })
    renderWordPage()

    const notes = await screen.findByRole('region', { name: 'Notes' })
    const text = within(notes).getByText(/petra \+ ichor/)
    expect(text.textContent).toBe('Greek: petra + ichor.\nFrom a podcast.')
    expect(text).toHaveClass('whitespace-pre-line')
  })

  it('leaves out the notes when the word has none', async () => {
    getWord.mockResolvedValue({ ...petrichor, notes: null })
    renderWordPage()

    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument()
  })

  it('says so when the word is not in the notebook', async () => {
    getWord.mockRejectedValue(new ApiError(404, 'Word not found'))
    renderWordPage()

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /not in your notebook/i,
    )
    expect(screen.getByRole('link', { name: /see all your words/i })).toHaveAttribute(
      'href',
      paths.notebook,
    )
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
  })

  it('shows the error when loading fails, and loads again on "Try again"', async () => {
    getWord.mockRejectedValueOnce(new ApiError(500, 'The server is having a bad day.'))
    getWord.mockResolvedValueOnce(petrichor)
    const user = userEvent.setup()
    renderWordPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('The server is having a bad day.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('petrichor')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(getWord).toHaveBeenCalledTimes(2)
  })

  it('links each tag to the word’s topic filtered by that tag', async () => {
    getWord.mockResolvedValue({ ...petrichor, tags: ['nature', 'rain & sun'] })
    renderWordPage()

    const tags = within(await screen.findByRole('list', { name: 'Tags' })).getAllByRole('link')
    expect(tags).toHaveLength(2)
    expect(tags[0]).toHaveTextContent('#nature')
    expect(tags[0]).toHaveAttribute('href', '/app/topics/t1?tag=nature')
    // Characters that mean something in a URL are encoded.
    expect(tags[1]).toHaveAttribute('href', '/app/topics/t1?tag=rain%20%26%20sun')
  })

  it('links to the edit form', async () => {
    getWord.mockResolvedValue(petrichor)
    renderWordPage()

    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      paths.editWord('w1'),
    )
  })
})

describe('WordDetailPage: deleting', () => {
  it('asks before deleting and moves focus to the question', async () => {
    const { confirmation } = await openConfirmation()

    expect(confirmation).toHaveTextContent("Delete this word? It can't be undone.")
    expect(confirmation).toHaveFocus()
    // The confirmation takes the place of the button that opened it.
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1)
    expect(within(confirmation).getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(within(confirmation).getByRole('button', { name: 'Keep it' })).toBeInTheDocument()
    expect(removeWord).not.toHaveBeenCalled()
  })

  it('closes on "Keep it" and returns focus to Delete', async () => {
    const { user, confirmation } = await openConfirmation()

    await user.click(within(confirmation).getByRole('button', { name: 'Keep it' }))

    expect(screen.queryByRole('group', { name: /delete this word/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
    expect(removeWord).not.toHaveBeenCalled()
  })

  it('closes on Escape and returns focus to Delete', async () => {
    const { user } = await openConfirmation()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('group', { name: /delete this word/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
    expect(removeWord).not.toHaveBeenCalled()
  })

  it('deletes the word and goes back to its topic', async () => {
    const request = deferred<void>()
    removeWord.mockReturnValue(request.promise)
    const { user, confirmation } = await openConfirmation()

    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    // While the request is in flight, both buttons are off and the page says what it is doing.
    expect(removeWord).toHaveBeenCalledWith('w1')
    expect(within(confirmation).getByRole('button', { name: 'Deleting…' })).toBeDisabled()
    expect(within(confirmation).getByRole('button', { name: 'Keep it' })).toBeDisabled()

    request.resolve()

    expect(await screen.findByText('The topic page')).toBeInTheDocument()
  })

  it('shows why a delete failed and lets the user try again', async () => {
    removeWord.mockRejectedValueOnce(new ApiError(500, 'Could not delete the word.'))
    removeWord.mockResolvedValueOnce(undefined)
    const { user, confirmation } = await openConfirmation()

    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete the word.')
    // Still on the word page, with the buttons working again.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('petrichor')
    expect(within(confirmation).getByRole('button', { name: 'Keep it' })).toBeEnabled()
    // Focus is back on the question: the button that had it was disabled during the request.
    expect(confirmation).toHaveFocus()

    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('The topic page')).toBeInTheDocument()
    expect(removeWord).toHaveBeenCalledTimes(2)
  })

  it('goes back to the topic when the word was already deleted somewhere else', async () => {
    removeWord.mockRejectedValue(new ApiError(404, 'Word not found'))
    const { user, confirmation } = await openConfirmation()

    await user.click(within(confirmation).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('The topic page')).toBeInTheDocument()
  })
})
