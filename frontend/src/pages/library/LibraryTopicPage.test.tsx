import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { libraryApi } from '../../api/library.ts'
import { topicsApi } from '../../api/topics.ts'
import { wordsApi } from '../../api/words.ts'
import type { LibraryTopicWithWords } from '../../types/library.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { LibraryTopicPage } from './LibraryTopicPage.tsx'

vi.mock('../../api/library.ts', () => ({
  libraryApi: { list: vi.fn(), get: vi.fn(), copyTopic: vi.fn(), copyWord: vi.fn() },
}))
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))
vi.mock('../../api/words.ts', () => ({ wordsApi: { list: vi.fn() } }))

const getTopic = vi.mocked(libraryApi.get)
const copyTopic = vi.mocked(libraryApi.copyTopic)
const copyWord = vi.mocked(libraryApi.copyWord)
const listMyWords = vi.mocked(wordsApi.list)
const listMyTopics = vi.mocked(topicsApi.list)

const AIRPORT: LibraryTopicWithWords = {
  id: 't1',
  name: 'At the airport',
  color: 'sky',
  description: 'From check-in to baggage claim.',
  sharedBy: 'Sang',
  wordCount: 2,
  publishedAt: '2026-03-05T10:00:00.000Z',
  words: [
    {
      id: 'w2',
      term: 'layover',
      meaning: 'A short stop between two flights.',
      example: 'A six-hour layover in Doha.',
      tags: ['travel', 'flights'],
    },
    { id: 'w1', term: 'carry-on', meaning: 'A small bag for the cabin.', example: null, tags: [] },
  ],
}

/** A word of the reader's own notebook. */
function myWord(id: string, term: string, topicId: string | null = null): Word {
  return {
    id,
    term,
    meaning: `the meaning of ${term}`,
    example: null,
    ipa: null,
    partOfSpeech: null,
    tags: [],
    topicId,
    createdAt: '2026-04-01T10:00:00.000Z',
  }
}

/** A topic of the reader's own notebook. */
function myTopic(id: string, name: string): Topic {
  return {
    id,
    name,
    color: 'mint',
    description: null,
    sharedBy: null,
    publishedAt: null,
    wordCount: 0,
    createdAt: '2026-04-01T10:00:00.000Z',
  }
}

/** Puts a session in the browser's storage, the way a sign-in does. */
function signIn() {
  window.localStorage.setItem(
    'vocab-notebook:session',
    JSON.stringify({ email: 'ada@example.com' }),
  )
}

function renderAt(path = '/app/library/t1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/library/:id" element={<LibraryTopicPage />} />
        <Route path="/app/library" element={<h1>The library</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  for (const mock of [getTopic, copyTopic, copyWord, listMyWords, listMyTopics]) mock.mockReset()
  getTopic.mockResolvedValue(AIRPORT)
  listMyWords.mockResolvedValue([])
  listMyTopics.mockResolvedValue([])
})

describe('LibraryTopicPage', () => {
  it('says it is loading, then shows the topic, what it is about and who shared it', async () => {
    renderAt()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the topic…')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'At the airport' }),
    ).toBeInTheDocument()

    expect(getTopic).toHaveBeenCalledWith('t1')
    expect(screen.getByText('Shared topic · 2 words')).toBeInTheDocument()
    expect(screen.getByText('From check-in to baggage claim.')).toBeInTheDocument()
    expect(screen.getByText(/Shared by Sang/)).toHaveTextContent('Shared by Sang · 5 Mar 2026')
    // The title is set by an effect, which may run just after the heading is drawn.
    await waitFor(() => expect(document.title).toBe('At the airport · Library · Vocab Notebook'))
  })

  it('writes out every word in the order it came, with meaning, example and tags', async () => {
    renderAt()
    await screen.findByRole('heading', { level: 1, name: 'At the airport' })

    const terms = screen.getAllByRole('heading', { level: 2 })
    expect(terms.map((term) => term.textContent)).toEqual(['layover', 'carry-on'])

    const layover = terms[0].closest('li')!
    expect(layover).toHaveTextContent('A short stop between two flights.')
    expect(layover).toHaveTextContent('A six-hour layover in Doha.')
    expect(layover).toHaveTextContent('#travel')
    expect(layover).toHaveTextContent('#flights')
  })

  it('offers a signed-out reader "Sign in to add", which comes back here; no word is a link', async () => {
    renderAt()
    await screen.findByRole('heading', { level: 1, name: 'At the airport' })

    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/app/library', '/login?next=%2Fapp%2Flibrary%2Ft1'])
    expect(screen.getByRole('link', { name: 'Sign in to add' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(listMyWords).not.toHaveBeenCalled()
  })

  it('says "Shared anonymously" and leaves out a description that was not written', async () => {
    getTopic.mockResolvedValue({ ...AIRPORT, description: null, sharedBy: null })
    renderAt()
    await screen.findByRole('heading', { level: 1, name: 'At the airport' })

    expect(screen.getByText(/Shared anonymously/)).toBeInTheDocument()
    expect(screen.queryByText('From check-in to baggage claim.')).not.toBeInTheDocument()
  })

  it('says so when the topic has no words any more', async () => {
    getTopic.mockResolvedValue({ ...AIRPORT, wordCount: 0, words: [] })
    renderAt()

    expect(
      await screen.findByRole('heading', { name: 'No words in this topic right now' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Shared topic · 0 words')).toBeInTheDocument()
  })

  it('goes back to the library', async () => {
    const user = userEvent.setup()
    renderAt()
    await screen.findByRole('heading', { level: 1, name: 'At the airport' })

    await user.click(screen.getByRole('link', { name: 'Library' }))

    expect(screen.getByRole('heading', { name: 'The library' })).toBeInTheDocument()
  })

  it('says so when the topic is not in the library', async () => {
    getTopic.mockRejectedValue(new ApiError(404, 'Topic not found in the library.'))
    renderAt()

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This topic is not in the library' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the library' })).toHaveAttribute(
      'href',
      '/app/library',
    )
  })

  it('shows any other error, and loads the topic after "Try again"', async () => {
    const user = userEvent.setup()
    getTopic.mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server.'))
    renderAt()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This topic did not load')
    expect(alert).toHaveTextContent('Cannot reach the server.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'At the airport' }),
    ).toBeInTheDocument()
  })

  describe('for a signed-in reader', () => {
    beforeEach(signIn)

    it('marks the words already in the notebook, and offers "Add" for the others', async () => {
      listMyWords.mockResolvedValue([myWord('mine1', ' Carry-On ')])
      renderAt()

      const inNotebook = await screen.findByRole('link', { name: 'In your notebook' })
      expect(inNotebook).toHaveAttribute('href', '/app/words/mine1')
      expect(inNotebook.closest('li')).toHaveTextContent('carry-on')
      expect(screen.getByRole('button', { name: 'Add “layover” to my notebook' })).toBeVisible()
      expect(screen.queryByRole('link', { name: 'Sign in to add' })).not.toBeInTheDocument()
      expect(screen.getByText('1 word new to you, 1 already in your notebook')).toBeVisible()
    })

    it('adds the whole topic, then says what was added and skipped, with a link to it', async () => {
      const user = userEvent.setup()
      listMyWords.mockResolvedValue([myWord('mine1', 'carry-on')])
      copyTopic.mockResolvedValue({
        topic: myTopic('new1', 'At the airport'),
        added: 1,
        skipped: ['carry-on'],
      })
      renderAt()
      await screen.findByRole('link', { name: 'In your notebook' })

      listMyWords.mockResolvedValue([myWord('mine1', 'carry-on'), myWord('mine2', 'layover')])
      await user.click(screen.getByRole('button', { name: 'Add to my notebook' }))

      expect(copyTopic).toHaveBeenCalledWith('t1')
      const status = await screen.findByRole('status')
      expect(status).toHaveTextContent(
        'Added 1 word to ‘At the airport’, skipped 1 you already had.',
      )
      expect(within(status).getByRole('link', { name: 'Open ‘At the airport’' })).toHaveAttribute(
        'href',
        '/app/topics/new1',
      )
      // The notebook is read again, so every word now shows as in it.
      expect(await screen.findAllByRole('link', { name: 'In your notebook' })).toHaveLength(2)
      expect(screen.queryByRole('button', { name: /Add/ })).not.toBeInTheDocument()
    })

    it('says "Adding…" while it works, and shows why it failed', async () => {
      const user = userEvent.setup()
      let fail: (error: Error) => void = () => {}
      copyTopic.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)))
      renderAt()
      await screen.findByRole('heading', { level: 1, name: 'At the airport' })

      await user.click(screen.getByRole('button', { name: 'Add to my notebook' }))

      expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled()
      fail(new ApiError(404, 'Topic not found in the library.'))
      expect(await screen.findByText('Topic not found in the library.')).toBeVisible()
      expect(screen.getByRole('button', { name: 'Add to my notebook' })).toBeEnabled()
    })

    it('says so when nothing was added because every word was there already', async () => {
      const user = userEvent.setup()
      copyTopic.mockResolvedValue({ topic: null, added: 0, skipped: ['layover', 'carry-on'] })
      renderAt()
      await screen.findByRole('heading', { level: 1, name: 'At the airport' })

      await user.click(screen.getByRole('button', { name: 'Add to my notebook' }))

      expect(await screen.findByRole('status')).toHaveTextContent(
        'You already have every word of this topic, so nothing was added.',
      )
    })

    it('offers no "Add to my notebook" when every word is in the notebook already', async () => {
      listMyWords.mockResolvedValue([myWord('a', 'layover'), myWord('b', 'carry-on')])
      renderAt()

      expect(await screen.findByText('Every word here is in your notebook.')).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Add to my notebook' })).not.toBeInTheDocument()
    })

    it('adds one word to the topic the reader picks', async () => {
      const user = userEvent.setup()
      listMyTopics.mockResolvedValue([myTopic('trips', 'Trips'), myTopic('work', 'Work')])
      copyWord.mockResolvedValue(myWord('copy1', 'layover', 'trips'))
      renderAt()
      await screen.findByRole('heading', { level: 1, name: 'At the airport' })

      await user.click(screen.getByRole('button', { name: 'Add “layover” to my notebook' }))
      const dialog = screen.getByRole('dialog', { name: 'Add “layover”' })
      const select = within(dialog).getByRole('combobox', { name: /Topic/ })
      await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(3))
      expect(select).toHaveValue('')
      await user.selectOptions(select, 'Trips')
      await user.click(within(dialog).getByRole('button', { name: 'Add word' }))

      expect(copyWord).toHaveBeenCalledWith('t1', 'w2', 'trips')
      const added = await screen.findByRole('link', { name: 'In your notebook' })
      expect(added).toHaveAttribute('href', '/app/words/copy1')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('starts on the reader’s topic with the same name, and puts it in no topic if asked', async () => {
      const user = userEvent.setup()
      listMyTopics.mockResolvedValue([myTopic('mine', 'at the AIRPORT')])
      copyWord.mockResolvedValue(myWord('copy1', 'carry-on'))
      renderAt()
      await screen.findByRole('heading', { level: 1, name: 'At the airport' })

      await user.click(screen.getByRole('button', { name: 'Add “carry-on” to my notebook' }))
      const dialog = screen.getByRole('dialog', { name: 'Add “carry-on”' })
      const select = within(dialog).getByRole('combobox', { name: /Topic/ })
      await waitFor(() => expect(select).toHaveValue('mine'))
      await user.selectOptions(select, 'No topic')
      await user.click(within(dialog).getByRole('button', { name: 'Add word' }))

      expect(copyWord).toHaveBeenCalledWith('t1', 'w1', null)
    })

    it('shows in the pop-up why a word could not be added', async () => {
      const user = userEvent.setup()
      copyWord.mockRejectedValue(new ApiError(409, 'You already have “layover” in your notebook.'))
      renderAt()
      await screen.findByRole('heading', { level: 1, name: 'At the airport' })

      await user.click(screen.getByRole('button', { name: 'Add “layover” to my notebook' }))
      const dialog = screen.getByRole('dialog', { name: 'Add “layover”' })
      await user.click(within(dialog).getByRole('button', { name: 'Add word' }))

      expect(
        await within(dialog).findByText('You already have “layover” in your notebook.'),
      ).toBeVisible()
      expect(within(dialog).getByRole('button', { name: 'Add word' })).toBeEnabled()
    })
  })
})
