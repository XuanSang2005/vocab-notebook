import { describe, expect, it } from 'vitest'
import { detectSeparator, formatDelimited, parseDelimited } from './delimited.ts'

/** Only the fields of each row. */
const fieldsOf = (text: string, separator: '\t' | ',' | ';') =>
  parseDelimited(text, separator).map((row) => row.fields)

describe('parseDelimited', () => {
  it('splits rows at line breaks and fields at the separator', () => {
    expect(fieldsOf('apple\tquả táo\nbook\tquyển sách', '\t')).toEqual([
      ['apple', 'quả táo'],
      ['book', 'quyển sách'],
    ])
  })

  it('understands \\r\\n and \\r line breaks', () => {
    expect(fieldsOf('a,1\r\nb,2\rc,3\r\n', ',')).toEqual([
      ['a', '1'],
      ['b', '2'],
      ['c', '3'],
    ])
  })

  it('keeps separators, line breaks and doubled quotes inside quoted fields', () => {
    const text = 'term,meaning\r\n"hello, world","says ""hi""\nto everyone"\r\n'

    expect(fieldsOf(text, ',')).toEqual([
      ['term', 'meaning'],
      ['hello, world', 'says "hi"\nto everyone'],
    ])
  })

  it('keeps empty fields, including a quoted empty one and one at the end', () => {
    expect(fieldsOf('a,,""\nb,x,', ',')).toEqual([
      ['a', '', ''],
      ['b', 'x', ''],
    ])
  })

  it('leaves out empty lines and lines with only separators and spaces', () => {
    expect(fieldsOf('\n\na,1\n , \n\nb,2\n\n', ',')).toEqual([
      ['a', '1'],
      ['b', '2'],
    ])
  })

  it('drops a byte order mark at the start', () => {
    expect(fieldsOf('﻿term,meaning', ',')).toEqual([['term', 'meaning']])
  })

  it('keeps a quote in the middle of a field as it is', () => {
    expect(fieldsOf('5" nail,a short nail', ',')).toEqual([['5" nail', 'a short nail']])
  })

  it('runs a quoted field that never closes to the end of the text', () => {
    expect(fieldsOf('a,"open\nstill open', ',')).toEqual([['a', 'open\nstill open']])
  })

  it('tells on which line each row starts, counting line breaks inside quotes', () => {
    const rows = parseDelimited('a,"one\ntwo"\n\nb,x\r\nc,y', ',')

    expect(rows.map((row) => row.line)).toEqual([1, 4, 5])
  })
})

describe('detectSeparator', () => {
  it('finds tabs, as Quizlet exports by default', () => {
    expect(detectSeparator('apple\ta red, round fruit\nbook\tsomething; to read')).toBe('\t')
  })

  it('finds commas in a CSV file with a header', () => {
    expect(detectSeparator('term,meaning,example\napple,a fruit,"I ate one, then two"')).toBe(',')
  })

  it('finds semicolons even when the meanings have commas', () => {
    expect(detectSeparator('apple;a red, round fruit\nbook;pages, bound')).toBe(';')
  })

  it('takes commas when they are on every line, even in different numbers', () => {
    // Quizlet with "comma" between term and definition: definitions are not quoted.
    expect(detectSeparator('apple,a red, round fruit\nbook,pages')).toBe(',')
  })

  it('ignores separators inside quotes', () => {
    expect(detectSeparator('"a;b",1\n"c;d",2')).toBe(',')
  })

  it('falls back to tab when there is no separator at all', () => {
    expect(detectSeparator('apple\nbook')).toBe('\t')
    expect(detectSeparator('')).toBe('\t')
  })
})

describe('formatDelimited', () => {
  it('quotes only the fields that need it, doubling quotes', () => {
    const text = formatDelimited(
      [
        ['term', 'meaning'],
        ['hello, world', 'says "hi"\nto all'],
        ['plain', ''],
      ],
      ',',
    )

    expect(text).toBe('term,meaning\r\n"hello, world","says ""hi""\nto all"\r\nplain,')
  })

  it('reads back what it wrote', () => {
    const rows = [
      ['a', 'b;c', '"quoted"'],
      ['line\r\nbreak', '', 'tab\there'],
    ]

    for (const separator of ['\t', ',', ';'] as const) {
      expect(fieldsOf(formatDelimited(rows, separator), separator)).toEqual(rows)
    }
  })
})
