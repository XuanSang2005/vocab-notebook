import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { paths } from '../../routes.ts'
import { NotFoundPage } from './NotFoundPage.tsx'

function renderNotFound() {
  return render(
    <MemoryRouter initialEntries={['/no/such/page']}>
      <Routes>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('NotFoundPage', () => {
  it('says the page was not found', () => {
    renderNotFound()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/not found/i)
  })

  it('links to the notebook and to the landing page', () => {
    renderNotFound()
    expect(screen.getByRole('link', { name: 'Go to your words' })).toHaveAttribute(
      'href',
      paths.notebook,
    )
    expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', paths.landing)
  })
})
