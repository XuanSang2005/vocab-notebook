import { describe, expect, it } from 'vitest'
import { WORD_LIMITS } from '../../types/word.ts'
import {
  captureFromParams,
  cleanTerm,
  exampleFrom,
  looksLikeProperNoun,
  sourceNote,
  webAddress,
} from './capture.ts'

const capture = (query: Record<string, string>) => captureFromParams(new URLSearchParams(query))

describe('cleanTerm', () => {
  it('trims, tidies spaces and drops the quotes and punctuation around the words', () => {
    expect(cleanTerm('  “petrichor,”  ')).toBe('petrichor')
    expect(cleanTerm('(break   the ice).')).toBe('break the ice')
  })

  it('keeps the apostrophes and hyphens inside', () => {
    expect(cleanTerm("don't")).toBe("don't")
    expect(cleanTerm('Well-being')).toBe('well-being')
  })

  it('writes an ordinary word in lower case, even at the start of a sentence', () => {
    expect(cleanTerm('Serendipity', 'Serendipity struck again.')).toBe('serendipity')
    expect(cleanTerm('Ephemeral')).toBe('ephemeral')
  })

  it('keeps the capitals of names and acronyms', () => {
    expect(cleanTerm('London', 'We moved to London last year.')).toBe('London')
    expect(cleanTerm('New York')).toBe('New York')
    expect(cleanTerm('NASA')).toBe('NASA')
    expect(cleanTerm('iPhone')).toBe('iPhone')
  })
})

describe('looksLikeProperNoun', () => {
  it('needs a capital somewhere', () => {
    expect(looksLikeProperNoun('london', 'in london today')).toBe(false)
  })

  it('does not count a capital that only starts a sentence or a quote', () => {
    expect(looksLikeProperNoun('Still', 'It rained. Still, we went.')).toBe(false)
    expect(looksLikeProperNoun('Still', 'She said “Still waters run deep.”')).toBe(false)
  })

  it('treats a phrase with some words in lower case as ordinary', () => {
    expect(looksLikeProperNoun('Break the ice')).toBe(false)
  })
})

describe('exampleFrom', () => {
  it('keeps the sentence that holds the term', () => {
    expect(exampleFrom('It rained. The street smelled of petrichor. We left.', 'petrichor')).toBe(
      'The street smelled of petrichor.',
    )
  })

  it('finds the term whatever its case', () => {
    expect(exampleFrom('Serendipity struck twice.', 'serendipity')).toBe(
      'Serendipity struck twice.',
    )
  })

  it('gives nothing when the term is not in the context', () => {
    expect(exampleFrom('A sentence about something else.', 'petrichor')).toBe('')
  })

  it('takes the whole context when there is no term, if it fits', () => {
    expect(exampleFrom('  A quiet   morning. ', '')).toBe('A quiet morning.')
    expect(exampleFrom('x'.repeat(WORD_LIMITS.exampleMax + 1), '')).toBe('')
  })

  it('drops the quotes around a quoted sentence', () => {
    expect(exampleFrom('"The plan was ephemeral."', 'ephemeral')).toBe('The plan was ephemeral.')
  })
})

describe('webAddress', () => {
  it('accepts http and https addresses only', () => {
    expect(webAddress('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(webAddress(' http://example.com ')).toBe('http://example.com/')
    expect(webAddress('javascript:alert(1)')).toBeNull()
    expect(webAddress('not a url')).toBeNull()
    expect(webAddress('')).toBeNull()
    expect(webAddress(null)).toBeNull()
  })
})

describe('captureFromParams: from the bookmarklet', () => {
  it('fills the term and the example, and keeps the page', () => {
    expect(
      capture({
        term: 'Petrichor',
        context: 'Petrichor filled the air after the storm.',
        url: 'https://example.com/rain',
        title: 'Rain',
      }),
    ).toEqual({
      term: 'petrichor',
      example: 'Petrichor filled the air after the storm.',
      sourceUrl: 'https://example.com/rain',
      sourceTitle: 'Rain',
    })
  })

  it('leaves the example empty when the context does not hold the term', () => {
    expect(capture({ term: 'gist', context: 'Something unrelated.' }).example).toBe('')
  })

  it('works with nothing selected: only the page', () => {
    expect(capture({ url: 'https://example.com/a', title: 'A' })).toEqual({
      term: '',
      example: '',
      sourceUrl: 'https://example.com/a',
      sourceTitle: 'A',
    })
  })

  it('takes a selection too long for a word as the example', () => {
    const sentence = 'The committee postponed the vote until further notice was given.'
    expect(capture({ term: sentence })).toMatchObject({ term: '', example: sentence })
  })

  it('ignores an address that is not a web page', () => {
    expect(capture({ term: 'gist', url: 'javascript:alert(1)' }).sourceUrl).toBeNull()
  })

  it('works with an empty address', () => {
    expect(capture({})).toEqual({ term: '', example: '', sourceUrl: null, sourceTitle: null })
  })
})

describe('captureFromParams: from the Share menu', () => {
  it('takes a short text as the word', () => {
    expect(capture({ text: 'ubiquitous', title: 'Article' })).toMatchObject({
      term: 'ubiquitous',
      example: '',
    })
  })

  it('takes the address out of the text', () => {
    expect(capture({ text: 'Some sentence https://example.com/page', title: 'Example' })).toEqual({
      term: 'some sentence',
      example: '',
      sourceUrl: 'https://example.com/page',
      sourceTitle: 'Example',
    })
  })

  it('takes a sentence as the example', () => {
    expect(
      capture({
        text: 'The results were, frankly, underwhelming. Nobody expected that. https://news.example/x',
      }),
    ).toMatchObject({
      term: '',
      example: 'The results were, frankly, underwhelming. Nobody expected that.',
      sourceUrl: 'https://news.example/x',
    })
  })

  it('takes a short sentence as the example, not as the word', () => {
    expect(capture({ text: '"The results were, frankly, underwhelming."' })).toMatchObject({
      term: '',
      example: 'The results were, frankly, underwhelming.',
    })
    expect(capture({ text: 'Nobody saw it coming.' }).term).toBe('')
    expect(capture({ text: 'once in a blue moon' }).term).toBe('once in a blue moon')
    expect(capture({ text: 'Hello, world' }).term).toBe('hello, world')
  })

  it('reads the quoted selection and link-to-text address that Chrome on Android shares', () => {
    expect(
      capture({
        text: '"ephemeral"\nhttps://example.com/post#:~:text=ephemeral',
        title: 'A post',
      }),
    ).toMatchObject({
      term: 'ephemeral',
      sourceUrl: 'https://example.com/post#:~:text=ephemeral',
      sourceTitle: 'A post',
    })
  })

  it('prefers the url field to an address in the text', () => {
    expect(capture({ text: 'gist https://b.example', url: 'https://a.example/' }).sourceUrl).toBe(
      'https://a.example/',
    )
  })

  it('ignores a text that is only the address or only the title', () => {
    expect(capture({ text: 'https://example.com/a', title: 'A' })).toMatchObject({
      term: '',
      example: '',
      sourceUrl: 'https://example.com/a',
    })
    expect(capture({ text: 'A long page title here', title: 'A long page title here' }).term).toBe(
      '',
    )
  })
})

describe('sourceNote', () => {
  const page = { term: 'petrichor', example: '' }

  it('names the page and gives its address', () => {
    expect(sourceNote({ ...page, sourceUrl: 'https://example.com/a', sourceTitle: 'Rain' })).toBe(
      'From Rain: https://example.com/a',
    )
  })

  it('gives the address alone when the page had no title', () => {
    expect(sourceNote({ ...page, sourceUrl: 'https://example.com/a', sourceTitle: null })).toBe(
      'https://example.com/a',
    )
  })

  it('is empty without an address', () => {
    expect(sourceNote({ ...page, sourceUrl: null, sourceTitle: 'Rain' })).toBe('')
  })

  it('shortens a long title so the note fits the limit', () => {
    const note = sourceNote({
      ...page,
      sourceUrl: 'https://example.com/a',
      sourceTitle: 'x'.repeat(WORD_LIMITS.notesMax),
    })
    expect(note).toHaveLength(WORD_LIMITS.notesMax)
    expect(note).toMatch(/…: https:\/\/example\.com\/a$/)
  })
})
