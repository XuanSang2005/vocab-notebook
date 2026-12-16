import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Word } from '../../types/word.ts'
import { downloadText, fileNameFor, toAnkiFile, toCsvFile } from './exportFiles.ts'
import { readImport } from './importText.ts'

const word = (fields: Partial<Word>): Word => ({
  id: 'w',
  term: 'apple',
  meaning: 'quả táo',
  example: null,
  ipa: null,
  partOfSpeech: null,
  notes: null,
  tags: [],
  topicId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...fields,
})

const FULL = word({
  term: 'serendipity',
  meaning: 'a happy accident',
  example: 'Finding this café was "pure" serendipity.',
  ipa: '/ˌser.ənˈdɪp.ə.ti/',
  partOfSpeech: 'phrasal-verb',
  notes: 'Line one\nLine <two> & three\twith a tab',
  tags: ['noun', 'b2'],
})

describe('toAnkiFile', () => {
  it('starts with the header lines Anki reads, for one deck', () => {
    const lines = toAnkiFile([word({})], { deck: 'Travel' }).split('\n')

    expect(lines.slice(0, 6)).toEqual([
      '#separator:tab',
      '#html:true',
      '#notetype:Basic',
      '#deck:Travel',
      '#columns:Front\tBack\tTags',
      '#tags column:3',
    ])
  })

  it('writes one line per word: front, back and tags, separated by tabs', () => {
    const text = toAnkiFile([word({ tags: ['fruit', 'a1'] })], { deck: 'Food' })

    expect(text.endsWith('\napple\tquả táo\tfruit a1\n')).toBe(true)
  })

  it('puts the pronunciation and part of speech on the front, the rest on the back', () => {
    const line = toAnkiFile([FULL], { deck: 'Words' }).trimEnd().split('\n').at(-1)!
    const [front, back, tags, ...rest] = line.split('\t')

    expect(rest).toEqual([])
    expect(front).toBe(
      "serendipity<br><span style='color:#888;font-size:0.8em'>/ˌser.ənˈdɪp.ə.ti/ · phrasal verb</span>",
    )
    expect(back).toBe(
      'a happy accident' +
        '<br><br><i>Finding this café was &quot;pure&quot; serendipity.</i>' +
        "<br><br><span style='color:#888;font-size:0.8em'>Line one<br>Line &lt;two&gt; &amp; three with a tab</span>",
    )
    expect(tags).toBe('noun b2')
  })

  it('never writes a double quote, so Anki does not read a field as quoted', () => {
    const text = toAnkiFile([word({ term: '"quoted"', meaning: 'say "hi"' })], { deck: 'Q' })

    expect(text.split('\n').slice(6).join('\n')).not.toContain('"')
  })

  it('gives each word its own deck when asked, in a deck column', () => {
    const text = toAnkiFile([word({ topicId: 't1' }), word({ term: 'book' })], {
      deckOf: (w) => (w.topicId ? 'Inkling::Food' : 'Inkling'),
    })
    const lines = text.trimEnd().split('\n')

    expect(lines).toContain('#columns:Front\tBack\tTags\tDeck')
    expect(lines).toContain('#deck column:4')
    expect(lines.some((line) => line.startsWith('#deck:'))).toBe(false)
    expect(lines.slice(-2)).toEqual(['apple\tquả táo\t\tInkling::Food', 'book\tquả táo\t\tInkling'])
  })

  it('keeps a deck name on one line', () => {
    expect(toAnkiFile([], { deck: 'Two\nlines\there' })).toContain('#deck:Two lines here\n')
  })
})

describe('toCsvFile', () => {
  it('writes a header row and one quoted-where-needed row per word, after a BOM', () => {
    const text = toCsvFile([word({ tags: ['fruit', 'a1'] }), FULL])

    expect(text.startsWith('﻿term,meaning,example,ipa,partOfSpeech,tags,notes,focus\r\n')).toBe(
      true,
    )
    expect(text.split('\r\n')[1]).toBe('apple,quả táo,,,,fruit a1,,')
  })

  it('keeps the key words of a phrase, and imports them back', () => {
    const phrase = word({ term: 'meet hygiene standards', focus: 'meet' })

    const text = toCsvFile([phrase])

    expect(text.split('\r\n')[1]).toBe('meet hygiene standards,quả táo,,,,,,meet')
    expect(readImport(text).rows[0]!.word.focus).toBe('meet')
  })

  it('imports back to the same words', () => {
    const words = [word({ tags: ['fruit'] }), FULL, word({ term: 'a, b', meaning: '"x"\ny' })]

    const parsed = readImport(toCsvFile(words))

    expect(parsed.format).toBe('header')
    expect(parsed.rows.map((row) => row.problems)).toEqual([[], [], []])
    expect(parsed.rows.map((row) => row.word)).toEqual(
      words.map(({ term, meaning, example, ipa, partOfSpeech, notes, tags }) => ({
        term,
        meaning,
        example,
        ipa,
        partOfSpeech,
        notes,
        tags,
      })),
    )
  })
})

describe('fileNameFor', () => {
  it('makes a safe file name from a topic name', () => {
    expect(fileNameFor('Daily life!')).toBe('daily-life')
    expect(fileNameFor('Từ vựng IELTS')).toBe('tu-vung-ielts')
    expect(fileNameFor('???')).toBe('words')
  })
})

describe('downloadText', () => {
  const { createObjectURL, revokeObjectURL } = URL
  afterEach(() => {
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('saves the text as a file with the given name', async () => {
    vi.useFakeTimers()
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return 'blob:fake'
    })
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('travel.csv')
      expect(this.href).toBe('blob:fake')
    })

    downloadText('travel.csv', 'a,b', 'text/csv')

    expect(click).toHaveBeenCalledOnce()
    expect(blobs[0].type).toBe('text/csv;charset=utf-8')
    expect(await blobs[0].text()).toBe('a,b')
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake')
  })
})
