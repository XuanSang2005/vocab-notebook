import { describe, expect, it } from 'vitest'
import { NEXT_PATH_MAX, safeNextPath } from './auth.ts'

describe('safeNextPath', () => {
  it('keeps a page of the notebook', () => {
    expect(safeNextPath('/app')).toBe('/app')
    expect(safeNextPath('/app/review?topic=unsorted')).toBe('/app/review?topic=unsorted')
    expect(safeNextPath('/app#words')).toBe('/app#words')
  })

  it('refuses anything that could lead off the app', () => {
    expect(safeNextPath('https://example.com/app')).toBeNull()
    expect(safeNextPath('//example.com/app')).toBeNull()
    expect(safeNextPath('/app//example.com')).toBeNull()
    expect(safeNextPath('/app\\example')).toBeNull()
    expect(safeNextPath('/apple')).toBeNull()
    expect(safeNextPath('/app/\nSet-Cookie')).toBeNull()
  })

  it('refuses what is not text, empty or too long', () => {
    expect(safeNextPath(null)).toBeNull()
    expect(safeNextPath(['/app'])).toBeNull()
    expect(safeNextPath('')).toBeNull()
    expect(safeNextPath(`/app/${'a'.repeat(NEXT_PATH_MAX)}`)).toBeNull()
  })
})
