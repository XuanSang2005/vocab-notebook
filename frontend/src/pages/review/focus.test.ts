import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import { blankKeyWords, gradeGap, keyWordsOf } from './focus.ts'

const word = (term: string, focus: string | null = null, extra: Partial<Word> = {}): Word => ({
  id: `id-${term}`,
  term,
  meaning: 'a meaning',
  example: null,
  focus,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
})

const MEET = word('meet hygiene standards', 'meet')

describe('keyWordsOf', () => {
  it('cuts the term around its key words', () => {
    expect(keyWordsOf(MEET)).toEqual({ before: '', focus: 'meet', after: ' hygiene standards' })
  })

  it('gives nothing for no key words, key words not in the term, or the whole term', () => {
    expect(keyWordsOf(word('meet hygiene standards'))).toBeNull()
    expect(keyWordsOf(word('meet hygiene standards', 'reach'))).toBeNull()
    expect(keyWordsOf(word('smell awful', 'smell awful'))).toBeNull()
    expect(keyWordsOf(word('effect', 'effect'))).toBeNull()
  })
})

describe('blankKeyWords', () => {
  it('leaves out only the key words where the whole term stands', () => {
    expect(blankKeyWords('Every kitchen must meet hygiene standards.', MEET)).toEqual({
      parts: ['Every kitchen must ', ' hygiene standards.'],
      answer: 'meet',
    })
    expect(
      blankKeyWords('I want A clear career path.', word('a clear career path', 'clear')),
    ).toEqual({ parts: ['I want A ', ' career path.'], answer: 'clear' })
  })

  it('leaves out the key words standing once on their own when the term is not there', () => {
    expect(
      blankKeyWords(
        'She gave me credit for the idea.',
        word('give someone credit for', 'credit for'),
      ),
    ).toEqual({ parts: ['She gave me ', ' the idea.'], answer: 'credit for' })
  })

  it('gives nothing when neither can be found once, or the word has no key words', () => {
    expect(blankKeyWords('The kitchen met them.', MEET)).toBeNull()
    expect(blankKeyWords('Meet me, then meet them.', MEET)).toBeNull()
    expect(blankKeyWords('We will be meeting soon.', MEET)).toBeNull()
    expect(blankKeyWords('We meet hygiene standards.', word('meet hygiene standards'))).toBeNull()
    expect(blankKeyWords(null, MEET)).toBeNull()
  })
})

describe('gradeGap', () => {
  it('is exact for the gap’s words, and for the whole phrase with them in it', () => {
    expect(gradeGap('met', MEET, 'met')).toBe('exact')
    expect(gradeGap('Met hygiene standards', MEET, 'met')).toBe('exact')
    expect(gradeGap('meet hygiene standards', MEET, 'meet')).toBe('exact')
  })

  it('is close for a slip, or for the key words in another form', () => {
    expect(gradeGap('meeet', MEET, 'meet')).toBe('close')
    expect(gradeGap('meet', MEET, 'met')).toBe('close')
    expect(gradeGap('meet hygiene standards', MEET, 'met')).toBe('close')
  })

  it('is wrong for another word', () => {
    expect(gradeGap('reach', MEET, 'meet')).toBe('wrong')
    expect(gradeGap('', MEET, 'meet')).toBe('wrong')
  })

  it('grades a word without key words against the term, as before', () => {
    const keepUp = word('keep up with')
    expect(gradeGap('kept up with', keepUp, 'kept up with')).toBe('exact')
    expect(gradeGap('keep up with', keepUp, 'kept up with')).toBe('close')
    expect(gradeGap('keep on', keepUp, 'kept up with')).toBe('wrong')
  })
})
