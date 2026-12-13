/**
 * Reading and writing text in rows and columns: CSV (comma), semicolon-separated and
 * tab-separated text, as spreadsheets and Quizlet export them. Quoting follows RFC 4180: a
 * field in double quotes may hold the separator, line breaks and doubled quotes ("").
 */

/** The characters that can separate the columns of a row. */
export type Separator = '\t' | ',' | ';'

/** Every separator, in the order auto-detection prefers them when they fit equally well. */
export const SEPARATORS: Separator[] = ['\t', ';', ',']

/** One row of the text: its fields, and the line of the text it starts on (counted from 1). */
export interface DelimitedRow {
  line: number
  fields: string[]
}

/** The byte order mark some programs (Excel) put at the start of a UTF-8 file. */
const BOM = '﻿'

/** Drops a byte order mark from the start of the text, if there is one. */
export function stripBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(BOM.length) : text
}

/**
 * Splits text into rows of fields. Rows end at a line break (\n, \r\n or \r) that is not
 * inside quotes; rows with nothing in them are left out.
 *
 * Lenient where files often are: a quote in the middle of a field that did not start with one
 * is kept as an ordinary character, and a quoted field that never closes runs to the end.
 */
export function parseDelimited(text: string, separator: Separator): DelimitedRow[] {
  const rows: DelimitedRow[] = []
  const input = stripBom(text)

  let fields: string[] = []
  let field = ''
  let line = 1
  let rowLine = 1
  let inQuotes = false
  // True when the field began with a quote: its text so far came from inside quotes.
  let quoted = false

  const endField = () => {
    fields.push(field)
    field = ''
    quoted = false
  }
  const endRow = () => {
    endField()
    if (fields.some((value) => value.trim() !== '')) rows.push({ line: rowLine, fields })
    fields = []
  }

  for (let i = 0; i < input.length; i++) {
    const char = input[i]

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        if (char === '\n' || (char === '\r' && input[i + 1] !== '\n')) line++
        field += char
      }
      continue
    }

    if (char === '"' && field === '' && !quoted) {
      inQuotes = true
      quoted = true
    } else if (char === separator) {
      endField()
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++
      endRow()
      line++
      rowLine = line
    } else {
      field += char
    }
  }
  if (field !== '' || fields.length > 0 || quoted) endRow()

  return rows
}

/**
 * How many times `separator` appears outside quotes on each of the first `limit` rows of the
 * text. A line break inside quotes does not end a row; rows with nothing in them are left out.
 */
function countPerRow(text: string, separator: Separator, limit: number): number[] {
  const counts: number[] = []
  let count = 0
  let empty = true
  let inQuotes = false
  for (const char of text) {
    if (counts.length >= limit) break
    if (char === '"') inQuotes = !inQuotes
    if (!inQuotes && (char === '\n' || char === '\r')) {
      if (!empty) counts.push(count)
      count = 0
      empty = true
      continue
    }
    if (char === separator && !inQuotes) count++
    if (char.trim() !== '') empty = false
  }
  if (!empty && counts.length < limit) counts.push(count)
  return counts
}

/**
 * Guesses which separator the text uses, from its first rows (up to 20): the one found on
 * every row, preferring one found the same number of times on each. When several fit as well,
 * tab wins over semicolon, and semicolon over comma (a meaning often has commas in it). Text
 * with none of them is taken as tab-separated: one column.
 */
export function detectSeparator(text: string): Separator {
  const input = stripBom(text)
  let best: { separator: Separator; consistent: boolean } | null = null
  for (const separator of SEPARATORS) {
    const counts = countPerRow(input, separator, 20)
    if (counts.length === 0 || counts.some((count) => count === 0)) continue
    const consistent = counts.every((count) => count === counts[0])
    if (!best || (consistent && !best.consistent)) best = { separator, consistent }
  }
  return best?.separator ?? '\t'
}

/** A field as written in a file: in quotes when it holds the separator, a quote or a line break. */
function formatField(value: string, separator: Separator): string {
  const needsQuotes =
    value.includes(separator) || value.includes('"') || value.includes('\n') || value.includes('\r')
  return needsQuotes ? `"${value.replaceAll('"', '""')}"` : value
}

/** Writes rows of fields as text, one row per line (CRLF, as RFC 4180 says). */
export function formatDelimited(rows: string[][], separator: Separator): string {
  return rows
    .map((fields) => fields.map((value) => formatField(value, separator)).join(separator))
    .join('\r\n')
}
