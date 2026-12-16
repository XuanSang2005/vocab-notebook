import { describe, expect, it } from 'vitest'
import { hintAt, hintLevels } from './hints.ts'

describe('hints', () => {
  it('shows one more whole word at each level of an answer of several words, never the last', () => {
    expect(hintLevels('kept up with')).toBe(3)
    expect(hintAt('kept up with', 0)).toBe('k… u… w…')
    expect(hintAt('kept up with', 1)).toBe('kept u… w…')
    expect(hintAt('kept up with', 2)).toBe('kept up w…')
    expect(hintAt('kept up with', 5)).toBe('kept up w…')
  })

  it('shows one more letter at each level of a single word, up to half of it', () => {
    expect(hintLevels('meet')).toBe(2)
    expect(hintAt('meet', 0)).toBe('m…')
    expect(hintAt('meet', 1)).toBe('me…')
    expect(hintLevels('hygiene')).toBe(3)
    expect(hintAt('hygiene', 2)).toBe('hyg…')
    expect(hintAt('hygiene', 9)).toBe('hyg…')
  })

  it('has only the first letter for a short word', () => {
    expect(hintLevels('for')).toBe(1)
    expect(hintAt('for', 1)).toBe('f…')
  })
})
