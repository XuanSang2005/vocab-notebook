import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { paths } from '../../routes.ts'
import { installFakeSpeech } from '../../test/fakeSpeech.ts'
import type { Word } from '../../types/word.ts'
import { WordRow, WordRows } from './WordRow.tsx'

const wanderlust: Word = {
  id: 'w1',
  term: 'wanderlust',
  meaning: 'A strong wish to travel.',
  example: 'Her wanderlust took her to Peru.',
  tags: ['travel'],
  topicId: null,
  createdAt: '2026-12-01T10:00:00.000Z',
}

function renderRow() {
  return render(
    <MemoryRouter initialEntries={['/list']}>
      <Routes>
        <Route
          path="/list"
          element={
            <WordRows>
              <WordRow word={wanderlust} />
            </WordRows>
          }
        />
        <Route path={paths.word(':id')} element={<p>Word page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WordRow', () => {
  it('has no speaker where the browser cannot speak', () => {
    renderRow()
    expect(screen.queryByRole('button', { name: /pronounce/i })).not.toBeInTheDocument()
  })

  it('reads the term aloud without leaving the list', async () => {
    const user = userEvent.setup()
    const fake = installFakeSpeech()
    renderRow()

    await user.click(screen.getByRole('button', { name: 'Pronounce “wanderlust”' }))

    expect(fake.last()?.text).toBe('wanderlust')
    expect(screen.queryByText('Word page')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'wanderlust' })).toBeInTheDocument()
  })

  it('links the term to the word’s page, with the speaker outside the link', async () => {
    const user = userEvent.setup()
    installFakeSpeech()
    renderRow()

    // Named by the term alone: no button inside, so nothing else is read as its name.
    const link = screen.getByRole('link', { name: 'wanderlust' })
    expect(link).toHaveAttribute('href', paths.word('w1'))
    expect(within(link).queryByRole('button')).not.toBeInTheDocument()
    const row = link.closest('li')!
    expect(within(row).getByRole('button', { name: 'Pronounce “wanderlust”' })).toBeInTheDocument()
    expect(within(row).getByText('A strong wish to travel.')).toBeInTheDocument()

    await user.click(link)
    expect(screen.getByText('Word page')).toBeInTheDocument()
  })

  it('shows the part of speech, short, beside the term', () => {
    render(
      <MemoryRouter>
        <WordRows>
          <WordRow word={{ ...wanderlust, partOfSpeech: 'noun' }} />
        </WordRows>
      </MemoryRouter>,
    )
    expect(screen.getByText('n.')).toHaveAttribute('aria-hidden')
    expect(screen.getByText('noun')).toBeInTheDocument()
  })

  it('shows how the term is said beside it', () => {
    render(
      <MemoryRouter>
        <WordRows>
          <WordRow word={{ ...wanderlust, ipa: '/ˈwɒn.də.lʌst/' }} />
        </WordRows>
      </MemoryRouter>,
    )
    expect(screen.getByText('/ˈwɒn.də.lʌst/')).toHaveTextContent('Pronunciation: /ˈwɒn.də.lʌst/')
  })
})
