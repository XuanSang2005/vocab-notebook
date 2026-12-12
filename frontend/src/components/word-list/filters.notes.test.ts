import { describe, expect, it } from 'vitest'
import type { Word } from '../../types/word.ts'
import { filterWords } from './filters.ts'

const word = (term: string, fields: Partial<Word> = {}): Word => ({
  id: term,
  term,
  meaning: `the meaning of ${term}`,
  example: null,
  tags: [],
  topicId: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...fields,
})

describe('filterWords', () => {
  it('finds a word by what its notes say, ignoring case', () => {
    const words = [word('petrichor', { notes: 'Heard on a Podcast' }), word('lucky')]

    const found = filterWords(words, { query: 'podcast', tag: null, mastery: null, sort: 'newest' })

    expect(found.map((match) => match.term)).toEqual(['petrichor'])
  })
})
