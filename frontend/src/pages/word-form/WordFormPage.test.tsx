import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import { paths } from '../../routes.ts'
import type { Topic } from '../../types/topic.ts'
import { WORD_LIMITS, type Word } from '../../types/word.ts'
import { WordForm } from '../../components/word-form/WordForm.tsx'
import { WordFormPage } from './WordFormPage.tsx'

/** A test-only address that shows the bare form, the way the "New word" pop-up uses it. */
const COMPOSE = '/compose'

// The real `ApiError` is kept; only the calls to the server are replaced.
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return {
    ...original,
    wordsApi: {
      list: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
    },
  }
})

// The edit page asks for the topics too; these tests have none.
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn(async () => []) } }))

const api = vi.mocked(wordsApi)

const TRAVEL: Topic = {
  id: 't-1',
  name: 'Travel',
  color: 'sky',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 3,
  createdAt: '2026-11-01T09:00:00.000Z',
}

const petrichor: Word = {
  id: 'w-7',
  term: 'petrichor',
  meaning: 'The smell of rain on dry earth.',
  example: 'The whole street smelled of petrichor.',
  tags: ['nature', 'weather'],
  topicId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
}

/** Shows the current address, so a test can check where the page went. */
function CurrentPath() {
  return <p data-testid="path">{useLocation().pathname}</p>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={COMPOSE} element={<WordForm />} />
        <Route path={paths.editWord(':id')} element={<WordFormPage />} />
        <Route path="*" element={<p>Another page</p>} />
      </Routes>
      <CurrentPath />
    </MemoryRouter>,
  )
}

const termInput = () => screen.getByLabelText(/word or phrase/i)
const meaningInput = () => screen.getByLabelText(/meaning/i)
const exampleInput = () => screen.getByLabelText(/example/i)
const tagInput = () => screen.getByRole('textbox', { name: /tags/i })
const saveButton = () => screen.getByRole('button', { name: /^sav/i })

/** A promise the test finishes by hand, to look at the page while a save is in flight. */
function pending<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('WordFormPage, adding', () => {
  it('is named as a new word and starts in the term field', () => {
    renderAt(COMPOSE)

    expect(screen.getByRole('form', { name: 'New word' })).toBeInTheDocument()
    expect(termInput()).toHaveFocus()
    expect(api.get).not.toHaveBeenCalled()
  })

  it('shows required-field errors on save and focuses the first invalid field', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.click(saveButton())

    expect(termInput()).toHaveFocus()
    expect(termInput()).toHaveAttribute('aria-invalid', 'true')
    expect(termInput()).toHaveAccessibleDescription(/write the word or phrase/i)
    expect(meaningInput()).toHaveAttribute('aria-invalid', 'true')
    expect(meaningInput()).toHaveAccessibleDescription(/write what it means/i)
    expect(exampleInput()).not.toHaveAttribute('aria-invalid')
    expect(api.create).not.toHaveBeenCalled()
  })

  it('focuses the meaning when it is the first invalid field', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.click(saveButton())

    expect(meaningInput()).toHaveFocus()
    expect(termInput()).not.toHaveAttribute('aria-invalid')
    expect(api.create).not.toHaveBeenCalled()
  })

  it('treats a field with only spaces as empty', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.type(termInput(), '   ')
    await user.type(meaningInput(), 'A meaning.')
    await user.click(saveButton())

    expect(termInput()).toHaveFocus()
    expect(termInput()).toHaveAttribute('aria-invalid', 'true')
    expect(api.create).not.toHaveBeenCalled()
  })

  it('shows a field error only after the user leaves the field', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    expect(termInput()).not.toHaveAttribute('aria-invalid')
    await user.tab()
    expect(termInput()).toHaveAttribute('aria-invalid', 'true')
    expect(meaningInput()).not.toHaveAttribute('aria-invalid')

    // The message clears as soon as the field is valid again.
    await user.type(termInput(), 'petrichor')
    expect(termInput()).not.toHaveAttribute('aria-invalid')
  })

  it('shows a quiet counter near the limit and an error past it', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.type(termInput(), 'short')
    expect(termInput()).not.toHaveAccessibleDescription()

    await user.clear(termInput())
    await user.click(termInput())
    await user.paste('a'.repeat(WORD_LIMITS.termMax - 5))
    expect(termInput()).toHaveAccessibleDescription('75 / 80 characters')
    expect(termInput()).not.toHaveAttribute('aria-invalid')

    await user.paste('123456')
    await user.tab()
    expect(termInput()).toHaveAttribute('aria-invalid', 'true')
    expect(termInput()).toHaveAccessibleDescription(/80 characters or fewer.*81 \/ 80/i)
  })

  it('sends the trimmed, normalised input and goes to the new word', async () => {
    const user = userEvent.setup()
    api.create.mockResolvedValue({ ...petrichor, id: 'w-42' })
    renderAt(COMPOSE)

    await user.type(termInput(), '  petrichor ')
    await user.type(meaningInput(), ' The smell of rain on dry earth.  ')
    await user.type(exampleInput(), '   ')
    await user.type(tagInput(), '#Nature{Enter} rainy  days,nature,')
    await user.click(saveButton())

    expect(api.create).toHaveBeenCalledExactlyOnceWith({
      term: 'petrichor',
      meaning: 'The smell of rain on dry earth.',
      example: null,
      tags: ['nature', 'rainy-days'],
      topicId: null,
    })
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(paths.word('w-42'))
  })

  it('saves a tag that is still in the tag input when Save is pressed', async () => {
    const user = userEvent.setup()
    api.create.mockResolvedValue({ ...petrichor, id: 'w-42' })
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.type(exampleInput(), ' It smelled of petrichor. ')
    await user.type(tagInput(), 'weather')
    await user.click(saveButton())

    expect(api.create).toHaveBeenCalledExactlyOnceWith({
      term: 'petrichor',
      meaning: 'The smell of rain.',
      example: 'It smelled of petrichor.',
      tags: ['weather'],
      topicId: null,
    })
  })

  it('does not save while the tag input holds a tag that is not allowed', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.type(tagInput(), 'c++')
    await user.click(saveButton())

    expect(api.create).not.toHaveBeenCalled()
    expect(tagInput()).toHaveFocus()
    expect(tagInput()).toHaveValue('c++')
    expect(tagInput()).toHaveAttribute('aria-invalid', 'true')
  })

  it('does not save when Enter is pressed in the tag input', async () => {
    const user = userEvent.setup()
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.type(tagInput(), 'nature{Enter}')

    expect(screen.getByRole('button', { name: 'Remove tag nature' })).toBeInTheDocument()
    expect(api.create).not.toHaveBeenCalled()
  })

  it('disables the save button while saving and saves only once', async () => {
    const user = userEvent.setup()
    const save = pending<Word>()
    api.create.mockReturnValue(save.promise)
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.click(saveButton())

    expect(saveButton()).toBeDisabled()
    expect(saveButton()).toHaveTextContent('Saving…')

    // A second submit that slips past the disabled button (Enter, a script) is ignored.
    fireEvent.submit(screen.getByRole('form', { name: 'New word' }))
    fireEvent.submit(screen.getByRole('form', { name: 'New word' }))
    expect(api.create).toHaveBeenCalledTimes(1)

    save.resolve({ ...petrichor, id: 'w-42' })
    expect(await screen.findByText('Another page')).toBeInTheDocument()
  })

  it('keeps what was typed and shows the message when saving fails', async () => {
    const user = userEvent.setup()
    api.create.mockRejectedValueOnce(new ApiError(500, 'The notebook is resting.'))
    api.create.mockResolvedValueOnce({ ...petrichor, id: 'w-42' })
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.type(exampleInput(), 'It smelled of petrichor.')
    await user.type(tagInput(), 'nature,')
    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('The notebook is resting.')
    expect(termInput()).toHaveValue('petrichor')
    expect(meaningInput()).toHaveValue('The smell of rain.')
    expect(exampleInput()).toHaveValue('It smelled of petrichor.')
    expect(screen.getByRole('button', { name: 'Remove tag nature' })).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(COMPOSE)

    // The button works again, and a second try can succeed.
    expect(saveButton()).toBeEnabled()
    expect(saveButton()).toHaveFocus()
    await user.click(saveButton())
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(api.create).toHaveBeenCalledTimes(2)
  })

  it('is written straight onto the sheet, with hints where nothing is typed yet', () => {
    renderAt(COMPOSE)

    expect(termInput()).toHaveAttribute('placeholder', 'new word')
    expect(meaningInput()).toHaveAttribute('placeholder', 'what it means, in your own words')
    expect(exampleInput()).toHaveAttribute('placeholder', 'a sentence that uses it')
    expect(tagInput()).toHaveAttribute('placeholder', '#tags')
  })

  it('saves with Ctrl+Enter from any field, even the tag field', async () => {
    const user = userEvent.setup()
    api.create.mockResolvedValue({ ...petrichor, id: 'new-id' })
    renderAt(COMPOSE)

    await user.type(termInput(), 'petrichor')
    await user.type(meaningInput(), 'The smell of rain.')
    await user.type(tagInput(), 'nature')
    await user.keyboard('{Control>}{Enter}{/Control}')

    expect(api.create).toHaveBeenCalledWith({
      term: 'petrichor',
      meaning: 'The smell of rain.',
      example: null,
      tags: ['nature'],
      topicId: null,
    })
    // The stamp shows first, then the saved word opens.
    expect(await screen.findByRole('button', { name: 'Kept!' })).toBeDisabled()
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(paths.word('new-id'))
  })

  it('has a Cancel link back to the notebook', () => {
    renderAt(COMPOSE)

    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', paths.notebook)
  })
})

describe('WordFormPage, editing', () => {
  it('shows a loading state, then the word filled in', async () => {
    const load = pending<Word>()
    api.get.mockReturnValue(load.promise)
    renderAt(paths.editWord('w-7'))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Edit word')
    expect(screen.getByRole('status')).toHaveTextContent(/opening the word/i)
    expect(api.get).toHaveBeenCalledWith('w-7')

    load.resolve(petrichor)

    expect(await screen.findByLabelText(/word or phrase/i)).toHaveValue('petrichor')
    expect(meaningInput()).toHaveValue('The smell of rain on dry earth.')
    expect(exampleInput()).toHaveValue('The whole street smelled of petrichor.')
    expect(screen.getByRole('button', { name: 'Remove tag nature' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove tag weather' })).toBeInTheDocument()
    // Only the add page puts the cursor in the term field.
    expect(termInput()).not.toHaveFocus()
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', paths.word('w-7'))
  })

  it('waits for the topics before showing the form, so nothing typed is thrown away', async () => {
    const user = userEvent.setup()
    const topics = pending<Topic[]>()
    vi.mocked(topicsApi.list).mockReturnValue(topics.promise)
    api.get.mockResolvedValue(petrichor)
    renderAt(paths.editWord('w-7'))

    // The word is here, the topics are not: still loading, nothing to type into yet.
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(screen.getByRole('status')).toHaveTextContent(/opening the word/i)
    expect(screen.queryByLabelText(/word or phrase/i)).not.toBeInTheDocument()

    topics.resolve([TRAVEL])
    const term = await screen.findByLabelText(/word or phrase/i)
    await user.type(term, 'ous')
    expect(screen.getByLabelText(/topic/i)).toBeInTheDocument()
    expect(termInput()).toHaveValue('petrichorous')
  })

  it('still shows the form, without the topic field, when the topics fail to load', async () => {
    vi.mocked(topicsApi.list).mockRejectedValue(new ApiError(500, 'No topics today.'))
    api.get.mockResolvedValue(petrichor)
    renderAt(paths.editWord('w-7'))

    expect(await screen.findByLabelText(/word or phrase/i)).toHaveValue('petrichor')
    expect(screen.queryByLabelText(/topic/i)).not.toBeInTheDocument()
  })

  it('saves the changes with update and goes back to the word', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue(petrichor)
    api.update.mockResolvedValue(petrichor)
    renderAt(paths.editWord('w-7'))

    const example = await screen.findByLabelText(/example/i)
    await user.clear(example)
    await user.clear(meaningInput())
    await user.type(meaningInput(), 'How rain smells. ')
    await user.click(screen.getByRole('button', { name: 'Remove tag weather' }))
    await user.type(tagInput(), 'Favourites')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(api.update).toHaveBeenCalledExactlyOnceWith('w-7', {
      term: 'petrichor',
      meaning: 'How rain smells.',
      example: null,
      tags: ['nature', 'favourites'],
      topicId: null,
    })
    expect(api.create).not.toHaveBeenCalled()
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(paths.word('w-7'))
  })

  it('keeps the changes and shows the message when the update fails', async () => {
    const user = userEvent.setup()
    api.get.mockResolvedValue(petrichor)
    api.update.mockRejectedValue(new ApiError(0, 'Cannot reach the server.'))
    renderAt(paths.editWord('w-7'))

    const term = await screen.findByLabelText(/word or phrase/i)
    await user.type(term, 'ous')
    await user.click(saveButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(termInput()).toHaveValue('petrichorous')
    expect(screen.getByTestId('path')).toHaveTextContent(paths.editWord('w-7'))
  })

  it('says the word is not in the notebook when the API answers 404', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'Word not found'))
    renderAt(paths.editWord('gone'))

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      /not in your notebook/i,
    )
    expect(screen.getByRole('link', { name: /back to your words/i })).toHaveAttribute(
      'href',
      paths.notebook,
    )
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/word or phrase/i)).not.toBeInTheDocument()
  })

  it('shows other load failures with a Try again button that loads again', async () => {
    const user = userEvent.setup()
    api.get.mockRejectedValueOnce(new ApiError(500, 'The notebook is resting.'))
    api.get.mockResolvedValueOnce(petrichor)
    renderAt(paths.editWord('w-7'))

    expect(await screen.findByRole('alert')).toHaveTextContent('The notebook is resting.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByLabelText(/word or phrase/i)).toHaveValue('petrichor')
    expect(api.get).toHaveBeenCalledTimes(2)
  })
})
