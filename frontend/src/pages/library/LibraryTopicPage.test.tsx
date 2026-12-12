import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/http.ts'
import { libraryApi } from '../../api/library.ts'
import type { LibraryTopicWithWords } from '../../types/library.ts'
import { LibraryTopicPage } from './LibraryTopicPage.tsx'

vi.mock('../../api/library.ts', () => ({ libraryApi: { list: vi.fn(), get: vi.fn() } }))

const getTopic = vi.mocked(libraryApi.get)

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
  getTopic.mockReset()
  getTopic.mockResolvedValue(AIRPORT)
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
    expect(document.title).toBe('At the airport · Library · Vocab Notebook')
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

  it('is for reading only: no word is a link and nothing can be changed', async () => {
    renderAt()
    await screen.findByRole('heading', { level: 1, name: 'At the airport' })

    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/app/library'])
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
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
})
