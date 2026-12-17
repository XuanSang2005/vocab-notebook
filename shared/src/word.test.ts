import { describe, expect, it } from 'vitest'
import { isPartOfSpeech, normaliseTerm, WORD_LIMITS } from './word.ts'

describe('normaliseTerm', () => {
  it('ignores case and spacing', () => {
    expect(normaliseTerm('  Break   The ICE ')).toBe('break the ice')
  })

  it('treats an accent stored as one character or as two the same', () => {
    expect(normaliseTerm('café')).toBe(normaliseTerm('café'))
  })

  it('lowers capitals the same whatever the language set (no Turkish dotless i)', () => {
    expect(normaliseTerm('INK')).toBe('ink')
  })
})

describe('isPartOfSpeech', () => {
  it('knows the parts of speech and nothing else', () => {
    expect(isPartOfSpeech('phrasal-verb')).toBe(true)
    expect(isPartOfSpeech('Noun')).toBe(false)
    expect(isPartOfSpeech(3)).toBe(false)
  })
})

describe('WORD_LIMITS.tagPattern', () => {
  it('takes letters and digits with single hyphens between them', () => {
    expect(WORD_LIMITS.tagPattern.test('phrasal-verb')).toBe(true)
    expect(WORD_LIMITS.tagPattern.test('b2')).toBe(true)
    expect(WORD_LIMITS.tagPattern.test('-verb')).toBe(false)
    expect(WORD_LIMITS.tagPattern.test('phrasal--verb')).toBe(false)
    expect(WORD_LIMITS.tagPattern.test('Verb')).toBe(false)
  })
})
