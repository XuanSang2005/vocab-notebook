import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HomePage } from './HomePage.tsx'

describe('HomePage', () => {
  it('renders the app title', () => {
    render(<HomePage />)
    expect(screen.getByRole('heading', { name: 'Vocab Notebook' })).toBeInTheDocument()
  })
})
