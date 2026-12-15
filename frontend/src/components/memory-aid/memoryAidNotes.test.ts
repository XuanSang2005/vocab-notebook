import { describe, expect, it } from 'vitest'
import type { MemoryAid } from '../../api/memoryAid.ts'
import { addToNotes, aidLines } from './memoryAidNotes.ts'

const DECISION: MemoryAid = {
  mnemonic: 'De-ci-sion: "đề xuất xong" là phải quyết định.',
  parts: [
    { part: 'de-', meaning: 'dứt khoát' },
    { part: '-cis-', meaning: 'cắt' },
    { part: '-ion', meaning: 'danh từ' },
  ],
  collocations: ['make a decision', 'a tough decision', 'reach a decision'],
}

describe('aidLines', () => {
  it('writes each part of the aid as one readable line', () => {
    expect(aidLines(DECISION)).toEqual({
      mnemonic: 'Memory: De-ci-sion: "đề xuất xong" là phải quyết định.',
      parts: 'Parts: de- (dứt khoát) + -cis- (cắt) + -ion (danh từ)',
      collocations: 'Collocations: make a decision, a tough decision, reach a decision',
    })
  })

  it('leaves out the parts Penny had nothing for', () => {
    expect(aidLines({ mnemonic: '', parts: [], collocations: ['make a decision'] })).toEqual({
      collocations: 'Collocations: make a decision',
    })
  })
})

describe('addToNotes', () => {
  it('starts empty notes with the lines', () => {
    expect(addToNotes('  ', ['Memory: a', 'Parts: b'])).toBe('Memory: a\nParts: b')
  })

  it('adds the lines under what is there, without changing it', () => {
    expect(addToNotes('Met it in a podcast.\n\n', ['Memory: a'])).toBe(
      'Met it in a podcast.\nMemory: a',
    )
  })

  it('does not add a line the notes have already', () => {
    expect(addToNotes('Memory: a\nmine', [' Memory: a ', 'Parts: b'])).toBe(
      'Memory: a\nmine\nParts: b',
    )
    expect(addToNotes('Memory: a', ['Memory: a'])).toBe('Memory: a')
  })
})
