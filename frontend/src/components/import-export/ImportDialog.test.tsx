import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topicsApi } from '../../api/topics.ts'
import { ApiError, wordsApi } from '../../api/words.ts'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { ImportDialog } from './ImportDialog.tsx'
import { useWordsChanged } from './wordsChanged.ts'

vi.mock('../../api/words.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../api/words.ts')>()
  return { ...real, wordsApi: { list: vi.fn(), import: vi.fn() } }
})
vi.mock('../../api/topics.ts', () => ({ topicsApi: { list: vi.fn() } }))

const importWords = vi.mocked(wordsApi.import)

const TRAVEL: Topic = {
  id: 't-travel',
  name: 'Travel',
  color: 'mint',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
}

const PASSPORT: Word = {
  id: 'w-1',
  term: 'passport',
  meaning: 'hộ chiếu',
  example: null,
  tags: [],
  topicId: TRAVEL.id,
  createdAt: '2026-01-01T00:00:00.000Z',
}

/** Counts the announcements an open page would hear. */
function Listener({ onChange }: { onChange: () => void }) {
  useWordsChanged(onChange)
  return null
}

function renderDialog(defaultTopicId: string | null = TRAVEL.id) {
  const onClose = vi.fn()
  const onChange = vi.fn()
  render(
    <MemoryRouter>
      <Listener onChange={onChange} />
      <ImportDialog open onClose={onClose} defaultTopicId={defaultTopicId} />
    </MemoryRouter>,
  )
  return { onClose, onChange }
}

const textBox = () => screen.getByLabelText('Paste your words')
const importButton = () => screen.getByRole('button', { name: /^import \d+ words?$/i })

/** Puts text in the box the way pasting does. */
async function paste(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(textBox())
  await user.paste(text)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(wordsApi.list).mockResolvedValue([PASSPORT])
  vi.mocked(topicsApi.list).mockResolvedValue([TRAVEL])
  importWords.mockResolvedValue({ created: 2, skipped: [] })
})

describe('ImportDialog', () => {
  it('previews pasted Quizlet cards and imports the ones that are ready', async () => {
    const user = userEvent.setup()
    const { onChange } = renderDialog()
    await screen.findByRole('option', { name: 'Travel' })

    await paste(user, 'apple\tquả táo\npassport\thộ chiếu\nbook\tquyển sách\napple\tagain')

    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.textContent)).toEqual([
      '1applequả táoReady',
      '2passporthộ chiếuLeft out: Already in Travel.',
      '3bookquyển sáchReady',
      '4appleagainLeft out: Same term as line 1.',
    ])
    expect(screen.getByRole('option', { name: 'Detect by itself (Tab)' })).toBeInTheDocument()

    await user.click(importButton())

    expect(importWords).toHaveBeenCalledWith({
      topicId: TRAVEL.id,
      words: [
        expect.objectContaining({ term: 'apple', meaning: 'quả táo' }),
        expect.objectContaining({ term: 'book', meaning: 'quyển sách' }),
      ],
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Added 2 words to Travel.')
    expect(onChange).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Open Travel' })).toHaveAttribute(
      'href',
      '/app/topics/t-travel',
    )
  })

  it('imports into the topic the person picks, checking that topic instead', async () => {
    const user = userEvent.setup()
    renderDialog()
    await screen.findByRole('option', { name: 'Travel' })
    await paste(user, 'passport\thộ chiếu')
    expect(importButton()).toBeDisabled()

    await user.selectOptions(screen.getByLabelText(/^topic/i), 'No topic')
    await user.click(importButton())

    expect(importWords).toHaveBeenCalledWith({ topicId: null, words: [expect.anything()] })
  })

  it('reads a CSV file into the box', async () => {
    const user = userEvent.setup()
    renderDialog()
    const file = new File(['﻿term,meaning,tags\r\n"hello, world",xin chào,"greeting"'], 'w.csv', {
      type: 'text/csv',
    })

    await user.upload(screen.getByLabelText(/choose a file/i), file)

    expect(await screen.findByText('hello, world')).toBeInTheDocument()
    expect(screen.getByText(/\(with a header row\)/)).toBeInTheDocument()
    expect(importButton()).toHaveTextContent('Import 1 word')
  })

  it('lets the person choose the separator', async () => {
    const user = userEvent.setup()
    renderDialog()
    await paste(user, 'a,b;c')

    await user.selectOptions(screen.getByLabelText('Columns separated by'), 'Semicolon')

    expect(screen.getByText('a,b')).toBeInTheDocument()
    expect(screen.getByText('c')).toBeInTheDocument()
  })

  it('refuses more than 500 words at once', async () => {
    const user = userEvent.setup()
    renderDialog()
    const lines = Array.from({ length: 501 }, (_, i) => `word${i}\tmeaning`).join('\n')

    await paste(user, lines)

    expect(screen.getByText(/at most 500 words at a time/i)).toBeInTheDocument()
    expect(importButton()).toBeDisabled()
  })

  it('shows why an import failed and lets the person try again', async () => {
    const user = userEvent.setup()
    renderDialog()
    importWords.mockRejectedValueOnce(new ApiError(400, 'That topic does not exist.'))
    await paste(user, 'apple\tquả táo')

    await user.click(importButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Not imported. That topic does not exist.',
    )
    await user.click(importButton())
    expect(await screen.findByRole('status')).toHaveTextContent(/added 2 words/i)
  })

  it('lists the words the server left out', async () => {
    const user = userEvent.setup()
    renderDialog(null)
    importWords.mockResolvedValue({
      created: 0,
      skipped: [{ term: 'apple', reason: 'Already among your words without a topic.' }],
    })
    await paste(user, 'apple\tquả táo')

    await user.click(importButton())

    expect(await screen.findByRole('status')).toHaveTextContent('Added 0 words without a topic.')
    expect(screen.getByRole('listitem')).toHaveTextContent(
      'apple: Already among your words without a topic.',
    )
  })
})
