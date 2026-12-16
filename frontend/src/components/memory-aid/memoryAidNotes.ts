import type { MemoryAid } from '../../api/memoryAid.ts'

/** The parts of a memory aid the learner can pick, in the order they are shown and added. */
export const AID_PARTS = ['mnemonic', 'parts', 'collocations'] as const
export type AidPart = (typeof AID_PARTS)[number]

/**
 * Each part of `aid` as the line it becomes in the notes, plain text a person can read anywhere
 * (the word page, an Anki export): "Memory: …", "Parts: bene- (tốt) + …", "Collocations: …".
 * A part Penny had nothing for is left out.
 */
export function aidLines(aid: MemoryAid): Partial<Record<AidPart, string>> {
  const lines: Partial<Record<AidPart, string>> = {}
  if (aid.mnemonic.trim()) lines.mnemonic = `Memory: ${aid.mnemonic.trim()}`
  if (aid.parts.length > 0) {
    lines.parts = `Parts: ${aid.parts.map(({ part, meaning }) => `${part} (${meaning})`).join(' + ')}`
  }
  if (aid.collocations.length > 0) {
    lines.collocations = `Collocations: ${aid.collocations.join(', ')}`
  }
  return lines
}

/**
 * `notes` with `lines` added at the end, each on its own line. What the learner wrote is kept
 * as it is (only blank lines at the end go), and a line the notes have already is not added
 * twice, so pressing "Add" again changes nothing.
 */
export function addToNotes(notes: string, lines: string[]): string {
  const existing = new Set(notes.split('\n').map((line) => line.trim()))
  const fresh = lines.map((line) => line.trim()).filter((line) => line && !existing.has(line))
  const kept = notes.trimEnd()
  if (fresh.length === 0) return kept
  return kept === '' ? fresh.join('\n') : `${kept}\n${fresh.join('\n')}`
}
