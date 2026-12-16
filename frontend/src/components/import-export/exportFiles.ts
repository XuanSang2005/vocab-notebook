import type { Word } from '../../types/word.ts'
import { partOfSpeechLabel } from '../word-form/partOfSpeech.ts'
import { formatDelimited } from './delimited.ts'

/**
 * The files the words can be exported as:
 * - **Anki**: a tab-separated text file with Anki's header lines, so Anki (2.1.54 or newer)
 *   imports it with no setup as "Basic" notes. Front: the term, with its pronunciation and part
 *   of speech under it. Back: the meaning, the example in italics, then the notes. Tags: the
 *   word's tags. The fields are HTML (`#html:true`), so line breaks survive as `<br>`.
 * - **CSV**: the columns the importer reads (see importText.ts), so a file exported here can
 *   be imported again.
 */

/** Text made safe for an HTML field of Anki's import: no markup, no tabs, no double quotes. */
function ankiHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replace(/\r\n|\r|\n/g, '<br>')
    .replaceAll('\t', ' ')
}

/** A deck name as Anki's header and deck column take it: one line, no tabs. */
const deckName = (name: string) => name.replace(/[\t\r\n]+/g, ' ').trim() || 'Inkling'

/**
 * Smaller grey text. Single quotes on purpose: a double quote at the start of a field would
 * make Anki read the field as quoted.
 */
const quiet = (html: string) => `<span style='color:#888;font-size:0.8em'>${html}</span>`

/** The front of a word's card: the term, then how it is said and what kind of word it is. */
function ankiFront(word: Word): string {
  const details = [word.ipa, word.partOfSpeech && partOfSpeechLabel(word.partOfSpeech)]
    .filter((detail): detail is string => Boolean(detail))
    .map(ankiHtml)
  const front = ankiHtml(word.term)
  return details.length > 0 ? `${front}<br>${quiet(details.join(' · '))}` : front
}

/** The back of a word's card: the meaning, then the example and the notes. */
function ankiBack(word: Word): string {
  let back = ankiHtml(word.meaning)
  if (word.example) back += `<br><br><i>${ankiHtml(word.example)}</i>`
  if (word.notes) back += `<br><br>${quiet(ankiHtml(word.notes))}`
  return back
}

/** Where the words go in Anki: one deck for all, or a deck for each word. */
export type AnkiDecks = { deck: string } | { deckOf: (word: Word) => string }

/** The words as a file for Anki's File › Import (see the note at the top). */
export function toAnkiFile(words: Word[], decks: AnkiDecks): string {
  const perWord = 'deckOf' in decks
  const header = [
    '#separator:tab',
    '#html:true',
    '#notetype:Basic',
    ...(perWord ? [] : [`#deck:${deckName(decks.deck)}`]),
    `#columns:${['Front', 'Back', 'Tags', ...(perWord ? ['Deck'] : [])].join('\t')}`,
    '#tags column:3',
    ...(perWord ? ['#deck column:4'] : []),
  ]
  const lines = words.map((word) =>
    [
      ankiFront(word),
      ankiBack(word),
      // Tags are lower-case letters, digits and hyphens: never a space or a tab.
      word.tags.join(' '),
      ...(perWord ? [deckName(decks.deckOf(word))] : []),
    ].join('\t'),
  )
  return `${[...header, ...lines].join('\n')}\n`
}

/** The columns of the CSV export, named as the importer reads them. */
export const CSV_COLUMNS = [
  'term',
  'meaning',
  'example',
  'ipa',
  'partOfSpeech',
  'tags',
  'notes',
  'focus',
]

/**
 * The words as a CSV file (RFC 4180) with a header row. It starts with a byte order mark so
 * that Excel reads it as UTF-8; the importer drops it.
 */
export function toCsvFile(words: Word[]): string {
  const rows = words.map((word) => [
    word.term,
    word.meaning,
    word.example ?? '',
    word.ipa ?? '',
    word.partOfSpeech ?? '',
    word.tags.join(' '),
    word.notes ?? '',
    word.focus ?? '',
  ])
  return `﻿${formatDelimited([CSV_COLUMNS, ...rows], ',')}\r\n`
}

/** A file name made from a topic's name: "Daily life!" gives "daily-life". */
export function fileNameFor(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug || 'words'
}

/** Makes the browser save `text` as a file called `fileName`. */
export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Some browsers start the download only after this turn; let them read the file first.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
