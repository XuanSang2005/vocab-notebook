import { describe, expect, it } from 'vitest'
import type { Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { checkAgainstNotebook, readImport, wordsToImport, type ImportRow } from './importText.ts'

/** A word as `readImport` gives it when only the term and meaning are filled in. */
const plain = (term: string, meaning: string) => ({
  term,
  meaning,
  example: null,
  ipa: null,
  partOfSpeech: null,
  notes: null,
  tags: [],
})

const topic = (id: string, name: string): Topic => ({
  id,
  name,
  color: 'mint',
  description: null,
  sharedBy: null,
  publishedAt: null,
  wordCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
})

const word = (term: string, topicId: string | null): Word => ({
  id: term,
  term,
  meaning: 'm',
  example: null,
  tags: [],
  topicId,
  createdAt: '2026-01-01T00:00:00.000Z',
})

const problemsOf = (rows: ImportRow[]) => rows.map((row) => row.problems)

describe('readImport, Quizlet cards', () => {
  it('reads term TAB definition lines', () => {
    const parsed = readImport('apple\tquả táo\nbook\tquyển sách\n')

    expect(parsed.separator).toBe('\t')
    expect(parsed.format).toBe('cards')
    expect(parsed.rows.map((row) => row.word)).toEqual([
      plain('apple', 'quả táo'),
      plain('book', 'quyển sách'),
    ])
    expect(parsed.rows.map((row) => row.line)).toEqual([1, 2])
    expect(problemsOf(parsed.rows)).toEqual([[], []])
  })

  it('keeps commas in a definition when comma is the separator', () => {
    const parsed = readImport('apple,a red, round fruit\nbook,pages', ',')

    expect(parsed.rows.map((row) => row.word.meaning)).toEqual(['a red, round fruit', 'pages'])
  })

  it('reads semicolon cards', () => {
    const parsed = readImport('apple;quả táo\nbook;quyển sách')

    expect(parsed.separator).toBe(';')
    expect(parsed.rows[1].word).toEqual(plain('book', 'quyển sách'))
  })

  it('uses the separator it is given over the one it would guess', () => {
    const parsed = readImport('a,b;c', ';')

    expect(parsed.rows[0].word).toEqual(plain('a,b', 'c'))
  })

  it('trims the term and the meaning', () => {
    expect(readImport('  apple  \t  quả táo \n').rows[0].word).toEqual(plain('apple', 'quả táo'))
  })
})

describe('readImport, with a header row', () => {
  it('maps the columns by name, in any order and case', () => {
    const text = [
      '﻿Notes,Part of speech,Word,Definition,Example,IPA,Tags',
      '"Sounds like ""seren-dipity""","N.",serendipity,"a happy, lucky accident","What luck,\nreally",/ˌser.ənˈdɪp.ə.ti/,"#Noun B2"',
    ].join('\r\n')

    const parsed = readImport(text)

    expect(parsed.separator).toBe(',')
    expect(parsed.format).toBe('header')
    expect(parsed.ignoredColumns).toEqual([])
    expect(parsed.rows).toEqual([
      {
        line: 2,
        word: {
          term: 'serendipity',
          meaning: 'a happy, lucky accident',
          example: 'What luck,\nreally',
          ipa: '/ˌser.ənˈdɪp.ə.ti/',
          partOfSpeech: 'noun',
          notes: 'Sounds like "seren-dipity"',
          tags: ['noun', 'b2'],
        },
        problems: [],
        warnings: [],
      },
    ])
  })

  it('reads what the app’s own CSV export writes', () => {
    const text =
      'term,meaning,example,ipa,partOfSpeech,tags,notes\r\nrun out,hết,,/rʌn aʊt/,phrasal-verb,verb b1,'

    const parsed = readImport(text)

    expect(parsed.rows[0].word).toEqual({
      term: 'run out',
      meaning: 'hết',
      example: null,
      ipa: '/rʌn aʊt/',
      partOfSpeech: 'phrasal-verb',
      notes: null,
      tags: ['verb', 'b1'],
    })
  })

  it('reads key words, as the term writes them, and leaves out those not in the term', () => {
    const parsed = readImport(
      'term,meaning,key words\nmeet hygiene standards,đạt chuẩn,Meet\na clear career path,rõ ràng,reach',
    )

    expect(parsed.rows[0]!.word.focus).toBe('meet')
    expect(parsed.rows[1]!.word).not.toHaveProperty('focus')
    expect(parsed.rows[1]!.warnings).toEqual([
      'The key words “reach” are not words of the term: left out.',
    ])
    expect(parsed.rows[1]!.problems).toEqual([])
  })

  it('lists the columns it does not know and leaves them out', () => {
    const parsed = readImport('term\tmeaning\tlevel\napple\tquả táo\tA1')

    expect(parsed.ignoredColumns).toEqual(['level'])
    expect(parsed.rows[0].word).toEqual(plain('apple', 'quả táo'))
  })

  it('takes a first row as a card when it does not name the term and another field', () => {
    expect(readImport('word\tmeaning').format).toBe('header')
    expect(readImport('apple\tmeaning').format).toBe('cards')
    expect(readImport('word1\tmeaning').format).toBe('cards')
  })

  it('splits tags at commas, turning spaces inside into hyphens', () => {
    const parsed = readImport('term;meaning;tags\nrun out;hết;"Phrasal verb, B1"')

    expect(parsed.rows[0].word.tags).toEqual(['phrasal-verb', 'b1'])
  })

  it('leaves out tags it cannot keep, and keeps the first 8, with warnings', () => {
    const parsed = readImport(
      'term,meaning,tags\na,b,"ok, b@d, t2, t3, t4, t5, t6, t7, t8, t9, t2"\n',
    )

    expect(parsed.rows[0].word.tags).toEqual(['ok', 't2', 't3', 't4', 't5', 't6', 't7', 't8'])
    expect(parsed.rows[0].warnings).toEqual([
      'The tag “b@d” is left out: tags use letters, digits and hyphens only.',
      'Only the first 8 tags are kept.',
    ])
    expect(parsed.rows[0].problems).toEqual([])
  })

  it('understands short parts of speech and leaves out unknown ones, with a warning', () => {
    const parsed = readImport('term,meaning,pos\na,b,adj.\nc,d,phr. v.\ne,f,gerund')

    expect(parsed.rows.map((row) => row.word.partOfSpeech)).toEqual([
      'adjective',
      'phrasal-verb',
      null,
    ])
    expect(parsed.rows[2].warnings).toEqual([
      '“gerund” is not a part of speech this app knows: left out.',
    ])
  })
})

describe('readImport, problems', () => {
  it('marks rows with no term or no meaning', () => {
    const parsed = readImport('term,meaning\n,lonely meaning\nlonely term,\n')

    expect(problemsOf(parsed.rows)).toEqual([['No term.'], ['No meaning.']])
  })

  it('marks fields that are too long, counting an emoji as one character', () => {
    const fine = '🙂'.repeat(80)
    const text = `term,meaning,notes\n${fine},ok,\n${'a'.repeat(81)},ok,${'n'.repeat(1001)}`

    expect(problemsOf(readImport(text).rows)).toEqual([
      [],
      ['The term is longer than 80 characters.', 'The notes is longer than 1000 characters.'],
    ])
  })

  it('marks a term that comes again, apart from case and spacing', () => {
    const parsed = readImport('apple\t1\nbook\t2\n  APPLE \t3')

    expect(problemsOf(parsed.rows)).toEqual([[], [], ['Same term as line 1.']])
  })

  it('gives nothing to import for empty text', () => {
    expect(readImport('').rows).toEqual([])
    expect(readImport('\n \n').rows).toEqual([])
  })
})

describe('checkAgainstNotebook', () => {
  const travel = topic('t-travel', 'Travel')
  const food = topic('t-food', 'Food')
  const context = {
    words: [word('Passport', travel.id), word('menu', food.id), word('hello', null)],
    topics: [travel, food],
  }
  const rows = readImport('passport\tm\nmenu\tm\nhello\tm\nnew\tm').rows

  it('will not import a term already in the destination topic', () => {
    const checked = checkAgainstNotebook(rows, { ...context, topicId: travel.id })

    expect(problemsOf(checked)).toEqual([['Already in Travel.'], [], [], []])
    expect(checked[1].warnings).toEqual(['You also have it in Food.'])
    expect(checked[2].warnings).toEqual(['You also have it among your words without a topic.'])
    expect(wordsToImport(checked).map((w) => w.term)).toEqual(['menu', 'hello', 'new'])
  })

  it('looks at the words without a topic when that is the destination', () => {
    const checked = checkAgainstNotebook(rows, { ...context, topicId: null })

    expect(problemsOf(checked)).toEqual([[], [], ['Already among your words without a topic.'], []])
  })
})
