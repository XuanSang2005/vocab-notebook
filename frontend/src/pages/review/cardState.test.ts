import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import { hintFor, slipDiff, typedPlaceholder, verdictText, wordCount } from './cardState.ts'
import type { Question } from './quiz.ts'

const word = (term: string, focus: string | null = null): Word => ({
  id: `id-${term}`,
  term,
  meaning: 'a meaning',
  example: null,
  focus,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
})

const ZEAL = word('zeal')
const MEET = word('meet hygiene standards', 'meet')

/** The marked letters of a diff, joined: what a slip shows as wrong. */
const wrong = (segments: { text: string; wrong: boolean }[]) =>
  segments
    .filter((segment) => segment.wrong)
    .map((segment) => segment.text)
    .join('')

describe('wordCount', () => {
  it('counts the words, whatever the spacing', () => {
    expect(wordCount('  kept   up with ')).toBe(3)
    expect(wordCount('')).toBe(0)
  })
})

describe('typedPlaceholder', () => {
  it('asks for what the box should hold', () => {
    expect(typedPlaceholder({ kind: 'listen-type', word: ZEAL })).toBe('Type what you hear')
    expect(typedPlaceholder({ kind: 'type-term', word: ZEAL })).toBe('Type the word')
    expect(typedPlaceholder({ kind: 'type-term', word: MEET })).toBe('Type the missing word')
    expect(
      typedPlaceholder({
        kind: 'context-blank',
        word: word('kept up with'),
        parts: ['She ', ' the news.'],
        answer: 'kept up with',
      }),
    ).toBe('Type the missing words')
  })
})

describe('hintFor', () => {
  it('has no hint for a question without a gap', () => {
    const question: Question = { kind: 'true-false', word: ZEAL, shown: ZEAL }
    expect(hintFor(question, 3)).toEqual({ hint: null, moreHints: false })
  })

  it('shows a hint on the app’s gaps only once asked for', () => {
    const question: Question = { kind: 'type-term', word: word('hygiene') }
    expect(hintFor(question, 0)).toEqual({ hint: null, moreHints: true })
    expect(hintFor(question, 1)).toEqual({ hint: 'h…', moreHints: true })
    expect(hintFor(question, 3)).toEqual({ hint: 'hyg…', moreHints: false })
  })

  it('shows the first letters of Penny’s gaps from the start', () => {
    const question: Question = {
      kind: 'context-blank',
      word: word('meet'),
      parts: ['They ', ' the rules.'],
      answer: 'meet',
    }
    expect(hintFor(question, 0)).toEqual({ hint: 'm…', moreHints: true })
    expect(hintFor(question, 1)).toEqual({ hint: 'me…', moreHints: false })
  })
})

describe('slipDiff', () => {
  it('marks the slip against the term when there is no gap', () => {
    const diff = slipDiff({ kind: 'type-term', word: word('hygiene') }, 'hygeine')
    expect(diff.inGap).toBe(false)
    expect(wrong(diff.answer)).not.toBe('')
  })

  it('marks it inside the gap when only the key words were typed', () => {
    const diff = slipDiff({ kind: 'type-term', word: MEET }, 'mete')
    expect(diff.inGap).toBe(true)
    expect(diff.term.map((segment) => segment.text).join('')).toBe('meet')
  })

  it('compares with the whole phrase when more words were typed than the gap holds', () => {
    const diff = slipDiff({ kind: 'type-term', word: MEET }, 'meet hygiene standrds')
    expect(diff.inGap).toBe(false)
    expect(diff.term.map((segment) => segment.text).join('')).toBe('meet hygiene standards')
  })
})

describe('verdictText', () => {
  const base = { given: 'zeal', correct: true, slip: false, hinted: false }

  it('says how the answer went', () => {
    expect(verdictText(base)).toBe('Correct!')
    expect(verdictText({ ...base, slip: true })).toBe('Almost! Watch the spelling:')
    expect(verdictText({ ...base, hinted: true })).toBe('Correct, with a hint')
    expect(verdictText({ ...base, correct: false })).toBe('Not quite')
    expect(verdictText({ ...base, given: '', correct: false })).toBe('Here is the answer')
  })
})
