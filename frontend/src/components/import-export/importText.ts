import { focusInTerm } from '../../types/focus.ts'
import type { Topic } from '../../types/topic.ts'
import { PARTS_OF_SPEECH, WORD_LIMITS, type PartOfSpeech, type Word } from '../../types/word.ts'
import { normaliseTerm } from '../word-form/duplicates.ts'
import { normaliseTag } from '../word-form/tags.ts'
import { detectSeparator, parseDelimited, type Separator } from './delimited.ts'

/**
 * Turning pasted text or a file into words to import, with what is wrong with each row.
 *
 * Two shapes of text are understood:
 * - **A header row** naming the columns (term, meaning, example, ipa, partOfSpeech, tags,
 *   notes, focus, or the other names in COLUMN_NAMES), as a spreadsheet or this app's CSV
 *   export has.
 * - **Cards** with no header: the term, a separator, then the meaning, one card per line, as
 *   Quizlet exports a set.
 */

/** The most words one import may hold. The backend's WORD_LIMITS.importMax is the same. */
export const IMPORT_MAX = 500

/** "auto" lets `detectSeparator` decide. */
export type SeparatorChoice = 'auto' | Separator

/** The fields of a word a column can fill. */
export type ImportField =
  'term' | 'meaning' | 'example' | 'ipa' | 'partOfSpeech' | 'tags' | 'notes' | 'focus'

/**
 * The names a header may give each column, written as `headerKey` makes them: lower case,
 * letters and digits only ("Part of speech" and "part_of_speech" are both "partofspeech").
 */
const COLUMN_NAMES: Record<ImportField, string[]> = {
  term: ['term', 'word', 'words', 'front', 'expression', 'vocabulary', 'vocab'],
  meaning: ['meaning', 'meanings', 'definition', 'definitions', 'back', 'translation'],
  example: ['example', 'examples', 'sentence', 'examplesentence'],
  ipa: ['ipa', 'pronunciation', 'phonetic', 'phonetics', 'transcription'],
  partOfSpeech: ['partofspeech', 'pos', 'wordclass', 'class'],
  tags: ['tags', 'tag'],
  notes: ['notes', 'note', 'mnemonic', 'comment', 'comments'],
  focus: ['focus', 'keywords', 'keyword'],
}

/** A header cell as it is looked up in COLUMN_NAMES. */
const headerKey = (cell: string) => cell.toLowerCase().replace(/[^a-z0-9]/g, '')

/** The short forms a part of speech may be written in, with or without the dot. */
const PART_OF_SPEECH_SHORT: Record<string, PartOfSpeech> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  conj: 'conjunction',
  interj: 'interjection',
  phr: 'phrase',
  'phr-v': 'phrasal-verb',
  'phrasal-verb': 'phrasal-verb',
}

/** A word as it will be sent to the API: trimmed, with null for what was not given. */
export interface ImportWord {
  term: string
  meaning: string
  example: string | null
  ipa: string | null
  partOfSpeech: PartOfSpeech | null
  notes: string | null
  /** The key words of a phrase, as the term writes them. Left out when none are given. */
  focus?: string
  tags: string[]
}

/** One row of the text, read as a word. */
export interface ImportRow {
  /** The line of the text the row starts on, counted from 1. */
  line: number
  word: ImportWord
  /** Why the row will not be imported. Empty when it will be. */
  problems: string[]
  /** What was left out or changed; the row is still imported. */
  warnings: string[]
}

/** What `readImport` found in the text. */
export interface ParsedImport {
  separator: Separator
  /** "header" when the first row names the columns, "cards" for term-separator-meaning lines. */
  format: 'header' | 'cards'
  /** The header cells that name no field this app knows: those columns are left out. */
  ignoredColumns: string[]
  rows: ImportRow[]
}

/** Counts characters as the backend (and PostgreSQL) does: an emoji is one. */
const characters = (text: string) => Array.from(text).length

/** The field each column fills, when `cells` (the first row) is a header; null when it is not. */
function readHeader(cells: string[]): (ImportField | null)[] | null {
  const taken = new Set<ImportField>()
  const columns = cells.map((cell) => {
    const key = headerKey(cell)
    const field = (Object.keys(COLUMN_NAMES) as ImportField[]).find(
      (candidate) => !taken.has(candidate) && COLUMN_NAMES[candidate].includes(key),
    )
    if (!field) return null
    taken.add(field)
    return field
  })
  // A header names the term and at least one more field; a lone "word" could be a card.
  return taken.has('term') && taken.size >= 2 ? columns : null
}

/** One part of speech as written in a file, or undefined when it is not one this app knows. */
function readPartOfSpeech(text: string): PartOfSpeech | undefined {
  const key = text.toLowerCase().replace(/\./g, '').trim().replace(/\s+/g, '-')
  if ((PARTS_OF_SPEECH as readonly string[]).includes(key)) return key as PartOfSpeech
  return PART_OF_SPEECH_SHORT[key]
}

/**
 * The tags in one cell. Commas or semicolons separate them when there are any, so that
 * "phrasal verb, b1" gives "phrasal-verb" and "b1"; otherwise spaces do ("travel b1", as Anki
 * and this app's CSV export write them). Tags that cannot be kept are left out, with a warning.
 */
function readTags(cell: string, warnings: string[]): string[] {
  const parts = /[,;]/.test(cell) ? cell.split(/[,;]/) : cell.split(/\s+/)
  const tags: string[] = []
  for (const part of parts) {
    const tag = normaliseTag(part)
    if (tag === '' || tags.includes(tag)) continue
    if (characters(tag) > WORD_LIMITS.tagMax || !WORD_LIMITS.tagPattern.test(tag)) {
      warnings.push(`The tag “${tag}” is left out: tags use letters, digits and hyphens only.`)
    } else {
      tags.push(tag)
    }
  }
  if (tags.length > WORD_LIMITS.tagsMax) {
    warnings.push(`Only the first ${WORD_LIMITS.tagsMax} tags are kept.`)
    return tags.slice(0, WORD_LIMITS.tagsMax)
  }
  return tags
}

/** The checks one field gets: its name in messages and its limit. */
const TEXT_LIMITS: Array<[field: keyof ImportWord, name: string, max: number]> = [
  ['term', 'The term', WORD_LIMITS.termMax],
  ['meaning', 'The meaning', WORD_LIMITS.meaningMax],
  ['example', 'The example', WORD_LIMITS.exampleMax],
  ['ipa', 'The pronunciation', WORD_LIMITS.ipaMax],
  ['notes', 'The notes', WORD_LIMITS.notesMax],
]

/** Builds one row from the text of its cells, checking each field as the backend would. */
function toRow(line: number, cells: Partial<Record<ImportField, string>>): ImportRow {
  const problems: string[] = []
  const warnings: string[] = []
  const text = (field: ImportField) => cells[field]?.trim() ?? ''
  const orNull = (value: string) => (value === '' ? null : value)

  let partOfSpeech: PartOfSpeech | null = null
  const writtenPartOfSpeech = text('partOfSpeech')
  if (writtenPartOfSpeech !== '') {
    partOfSpeech = readPartOfSpeech(writtenPartOfSpeech) ?? null
    if (!partOfSpeech) {
      warnings.push(`“${writtenPartOfSpeech}” is not a part of speech this app knows: left out.`)
    }
  }

  const word: ImportWord = {
    term: text('term'),
    meaning: text('meaning'),
    example: orNull(text('example')),
    ipa: orNull(text('ipa')),
    partOfSpeech,
    notes: orNull(text('notes')),
    tags: readTags(text('tags'), warnings),
  }

  // Key words that are not words of the term would be refused by the server: left out.
  const writtenFocus = text('focus')
  if (writtenFocus !== '' && word.term !== '') {
    const focus = focusInTerm(word.term, writtenFocus)
    if (focus) word.focus = focus
    else warnings.push(`The key words “${writtenFocus}” are not words of the term: left out.`)
  }

  if (word.term === '') problems.push('No term.')
  if (word.meaning === '') problems.push('No meaning.')
  for (const [field, name, max] of TEXT_LIMITS) {
    const value = word[field]
    if (typeof value === 'string' && characters(value) > max) {
      problems.push(`${name} is longer than ${max} characters.`)
    }
  }
  return { line, word, problems, warnings }
}

/**
 * Reads pasted text or the text of a file into rows. `choice` is the separator between
 * columns, or "auto" to guess it. Each row already says what is wrong with it on its own, and
 * a term that comes again is marked on its later rows; what the notebook already holds is
 * checked by `checkAgainstNotebook`.
 */
export function readImport(text: string, choice: SeparatorChoice = 'auto'): ParsedImport {
  const separator = choice === 'auto' ? detectSeparator(text) : choice
  const parsed = parseDelimited(text, separator)
  const columns = parsed.length > 0 ? readHeader(parsed[0].fields) : null

  let rows: ImportRow[]
  let ignoredColumns: string[] = []
  if (columns) {
    ignoredColumns = parsed[0].fields.filter(
      (cell, index) => columns[index] === null && cell.trim() !== '',
    )
    rows = parsed.slice(1).map(({ line, fields }) => {
      const cells: Partial<Record<ImportField, string>> = {}
      columns.forEach((field, index) => {
        if (field) cells[field] = fields[index] ?? ''
      })
      return toRow(line, cells)
    })
  } else {
    // A Quizlet card: everything after the first separator is the definition, which may itself
    // hold commas or semicolons when one of those is the separator (Quizlet does not quote).
    const rest = separator === '\t' ? ' ' : separator
    rows = parsed.map(({ line, fields }) =>
      toRow(line, { term: fields[0], meaning: fields.slice(1).join(rest) }),
    )
  }

  return {
    separator,
    format: columns ? 'header' : 'cards',
    ignoredColumns,
    rows: markRepeats(rows),
  }
}

/** Marks each row whose term already came on an earlier row. */
function markRepeats(rows: ImportRow[]): ImportRow[] {
  const firstLine = new Map<string, number>()
  return rows.map((row) => {
    const key = normaliseTerm(row.word.term)
    if (key === '') return row
    const earlier = firstLine.get(key)
    if (earlier === undefined) {
      firstLine.set(key, row.line)
      return row
    }
    return { ...row, problems: [...row.problems, `Same term as line ${earlier}.`] }
  })
}

/** Where the words go, and what the notebook already holds. */
export interface NotebookContext {
  /** Every word of the user. */
  words: Word[]
  topics: Topic[]
  /** The topic the words go in; null for none. */
  topicId: string | null
}

/**
 * Adds what the notebook says about each row: a term already in the destination will not be
 * imported (the backend would skip it too); one that is only in another topic is imported,
 * with a warning.
 */
export function checkAgainstNotebook(rows: ImportRow[], context: NotebookContext): ImportRow[] {
  const topicNames = new Map(context.topics.map((topic) => [topic.id, topic.name]))
  const placeOf = (topicId: string | null) =>
    topicId === null
      ? 'among your words without a topic'
      : `in ${topicNames.get(topicId) ?? 'another topic'}`

  // Where each term is now: the topic ids (null for none) of the words that have it.
  const places = new Map<string, Array<string | null>>()
  for (const word of context.words) {
    const key = normaliseTerm(word.term)
    places.set(key, [...(places.get(key) ?? []), word.topicId])
  }

  return rows.map((row) => {
    const found = places.get(normaliseTerm(row.word.term))
    if (!found) return row
    if (found.includes(context.topicId)) {
      const message = `Already ${placeOf(context.topicId)}.`
      return { ...row, problems: [...row.problems, message] }
    }
    const message = `You also have it ${placeOf(found[0])}.`
    return { ...row, warnings: [...row.warnings, message] }
  })
}

/** The words of the rows that will be imported: those with no problem. */
export function wordsToImport(rows: ImportRow[]): ImportWord[] {
  return rows.filter((row) => row.problems.length === 0).map((row) => row.word)
}
