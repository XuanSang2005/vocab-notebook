import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkWord, fillWord, type WordFill } from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import { wordsApi } from '../../api/words.ts'
import type { Word } from '../../types/word.ts'
import { WordForm } from './WordForm.tsx'

// The helper is switched on, with fake calls. Proof-reading finds nothing, so saves go through.
vi.mock('../../api/agent.ts', () => ({
  AGENT_CONNECTED: true,
  askAgent: vi.fn(),
  checkWord: vi.fn(),
  fillWord: vi.fn(),
}))
vi.mock('../../api/words.ts', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...original, wordsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() } }
})

const fill = vi.mocked(fillWord)
const create = vi.mocked(wordsApi.create)
const update = vi.mocked(wordsApi.update)

const APPLE_FILL: WordFill = {
  meaningVi: 'quả táo',
  example: 'She ate an apple after lunch.',
  ipa: '/ˈæp.əl/',
  partOfSpeech: 'noun',
}

const savedApple: Word = {
  id: 'w-1',
  term: 'apple',
  meaning: 'quả táo',
  example: null,
  ipa: '/ˈæp.əl/',
  partOfSpeech: 'noun',
  tags: [],
  topicId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
}

function renderForm({ word, compact = true }: { word?: Word; compact?: boolean } = {}) {
  render(
    <MemoryRouter>
      <WordForm word={word} onSaved={() => {}} onCancel={() => {}} compact={compact} />
    </MemoryRouter>,
  )
}

const term = () => screen.getByLabelText(/word or phrase/i)
const meaning = () => screen.getByLabelText(/^meaning/i)
const example = () => screen.getByLabelText(/^example/i)
const ipa = () => screen.getByLabelText(/^pronunciation/i)
const partOfSpeech = () => screen.getByLabelText(/^part of speech/i)
const fillButton = () => screen.getByRole('button', { name: /fill with penny|filling in/i })
const status = () => fillButton().parentElement!.querySelector('[aria-live]')!

beforeEach(() => {
  vi.mocked(checkWord).mockReset().mockResolvedValue([])
  vi.mocked(wordsApi.list).mockReset().mockResolvedValue([])
  fill.mockReset()
  create.mockReset().mockResolvedValue(savedApple)
  update.mockReset().mockResolvedValue(savedApple)
})

describe('WordForm, filling in with Penny', () => {
  it('can be used once a term is typed', async () => {
    const user = userEvent.setup()
    renderForm()
    expect(fillButton()).toBeDisabled()

    await user.type(term(), 'apple')
    expect(fillButton()).toBeEnabled()
  })

  it('fills only the empty fields, keeps what was typed, and marks what Penny wrote', async () => {
    const user = userEvent.setup()
    fill.mockResolvedValue(APPLE_FILL)
    renderForm()

    await user.type(term(), ' apple ')
    await user.type(meaning(), 'a round fruit')
    await user.click(fillButton())

    // What the learner wrote tells Penny which sense they mean.
    expect(fill).toHaveBeenCalledWith('apple', { meaning: 'a round fruit' })
    await vi.waitFor(() => expect(example()).toHaveValue('She ate an apple after lunch.'))
    expect(meaning()).toHaveValue('a round fruit')
    expect(ipa()).toHaveValue('/ˈæp.əl/')
    expect(partOfSpeech()).toHaveValue('noun')
    expect(status()).toHaveTextContent(
      'Penny filled in the example, pronunciation and part of speech. Check before saving.',
    )

    // Marked until the learner changes them; the learner's own meaning has no mark.
    expect(example()).toHaveAccessibleDescription(/filled in by penny/i)
    expect(partOfSpeech()).toHaveAccessibleDescription(/filled in by penny/i)
    expect(meaning()).not.toHaveAccessibleDescription(/filled in by penny/i)
    await user.type(example(), '!')
    expect(example()).not.toHaveAccessibleDescription(/filled in by penny/i)

    // Nothing is saved until the learner says so.
    expect(create).not.toHaveBeenCalled()
  })

  it('sends no context when only the term is typed', async () => {
    const user = userEvent.setup()
    fill.mockResolvedValue(APPLE_FILL)
    renderForm()

    await user.type(term(), 'apple')
    await user.click(fillButton())

    expect(fill).toHaveBeenCalledWith('apple', undefined)
    await vi.waitFor(() => expect(meaning()).toHaveValue('quả táo'))
  })

  it('offers its ideas under the fields when everything is filled in already', async () => {
    const user = userEvent.setup()
    fill.mockResolvedValue(APPLE_FILL)
    renderForm()

    await user.type(term(), 'apple')
    await user.type(ipa(), '/apl/')
    await user.selectOptions(partOfSpeech(), 'verb')
    await user.type(meaning(), 'a fruit')
    await user.type(example(), 'An apple a day.')
    await user.click(fillButton())

    expect(fill).toHaveBeenCalledWith('apple', {
      meaning: 'a fruit',
      example: 'An apple a day.',
      partOfSpeech: 'verb',
    })
    const useMeaning = await screen.findByRole('button', { name: 'Use Penny’s meaning: quả táo' })
    expect(status()).toHaveTextContent('Everything is filled in already.')
    // Nothing the learner typed has changed.
    expect(meaning()).toHaveValue('a fruit')
    expect(example()).toHaveValue('An apple a day.')
    expect(ipa()).toHaveValue('/apl/')
    expect(partOfSpeech()).toHaveValue('verb')

    await user.click(useMeaning)
    expect(meaning()).toHaveValue('quả táo')
    expect(useMeaning).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Use Penny’s part of speech: noun' }))
    expect(partOfSpeech()).toHaveValue('noun')
    expect(example()).toHaveValue('An apple a day.')
  })

  it('shows the other meanings as chips that replace the meaning', async () => {
    const user = userEvent.setup()
    fill.mockResolvedValue({ ...APPLE_FILL, alternatives: ['cây táo', 'Apple (công ty)'] })
    renderForm()

    await user.type(term(), 'apple')
    await user.click(fillButton())

    const chips = within(await screen.findByRole('group', { name: 'Other meanings' }))
    expect(chips.getByRole('button', { name: 'quả táo' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(chips.getByRole('button', { name: 'cây táo' }))
    expect(meaning()).toHaveValue('cây táo')
    expect(chips.getByRole('button', { name: 'cây táo' })).toHaveAttribute('aria-pressed', 'true')
    expect(chips.getByRole('button', { name: 'quả táo' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('says what went wrong, in Penny’s words, and changes nothing', async () => {
    const user = userEvent.setup()
    fill.mockRejectedValue(new ApiError(422, '“asdfgh” does not look like an English word.'))
    renderForm()

    await user.type(term(), 'asdfgh')
    await user.click(fillButton())

    expect(await screen.findByText('“asdfgh” does not look like an English word.')).toBe(status())
    expect(meaning()).toHaveValue('')
    expect(fillButton()).toHaveTextContent('Fill with Penny')
  })

  it('drops an answer that comes back after the term was changed', async () => {
    const user = userEvent.setup()
    let answer = (_fill: WordFill) => {}
    fill.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    renderForm()

    await user.type(term(), 'aple')
    await user.click(fillButton())
    expect(fillButton()).toHaveTextContent('Penny is filling in…')
    expect(fillButton()).toHaveAttribute('aria-disabled', 'true')

    await user.type(term(), '{Backspace}{Backspace}ple')
    expect(fillButton()).toHaveTextContent('Fill with Penny')
    await act(async () => answer(APPLE_FILL))

    expect(meaning()).toHaveValue('')
    expect(example()).toHaveValue('')
    expect(fill).toHaveBeenCalledTimes(1)
  })

  it('works on the notebook sheet of the edit page too', async () => {
    const user = userEvent.setup()
    fill.mockResolvedValue(APPLE_FILL)
    renderForm({ compact: false })

    await user.type(term(), 'apple')
    await user.click(fillButton())
    await vi.waitFor(() => expect(ipa()).toHaveValue('/ˈæp.əl/'))
  })
})

describe('WordForm, pronunciation and part of speech', () => {
  it('saves them with a new word', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(term(), 'apple')
    await user.type(ipa(), ' /ˈæp.əl/ ')
    await user.selectOptions(partOfSpeech(), 'noun')
    await user.type(meaning(), 'quả táo')
    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(create).toHaveBeenCalledWith({
      term: 'apple',
      meaning: 'quả táo',
      example: null,
      ipa: '/ˈæp.əl/',
      partOfSpeech: 'noun',
      tags: [],
      topicId: null,
    })
  })

  it('offers every part of speech, and none', () => {
    renderForm()
    const options = within(partOfSpeech())
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options[0]).toBe('Not set')
    expect(options).toContain('phrasal verb')
    expect(options).toHaveLength(13)
  })

  it('keeps the pronunciation within its limit', async () => {
    const user = userEvent.setup()
    renderForm()

    await user.type(term(), 'apple')
    await user.type(meaning(), 'quả táo')
    await user.click(ipa())
    await user.paste('/'.padEnd(81, 'a'))
    await user.click(screen.getByRole('button', { name: 'Save word' }))

    expect(create).not.toHaveBeenCalled()
    expect(ipa()).toHaveFocus()
    expect(ipa()).toHaveAccessibleDescription(/80 characters or fewer/)
  })

  it('starts an edit from the saved values, and sends only what changed', async () => {
    const user = userEvent.setup()
    renderForm({ word: savedApple, compact: false })
    expect(ipa()).toHaveValue('/ˈæp.əl/')
    expect(partOfSpeech()).toHaveValue('noun')

    await user.clear(ipa())
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(update).toHaveBeenCalledWith('w-1', {
      term: 'apple',
      meaning: 'quả táo',
      example: null,
      // Cleared: sent as none. The part of speech is unchanged, so it is left out.
      ipa: null,
      tags: [],
      topicId: null,
    })
  })
})
