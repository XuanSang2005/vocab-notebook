import { countCharacters } from '../validation/max-characters.decorator'

/**
 * Memory aids Penny suggests for a word (POST /api/agent/memory-aid), and how her answer is
 * read. The learner picks what they like and the app adds it to the word's notes, so every
 * limit here is chosen to keep the notes short: even the longest aid, written out as lines
 * ("Memory: …", "Parts: …", "Collocations: …"), leaves a good part of the notes field free.
 */
export const MEMORY_AID_LIMITS = {
  /** The most characters in the memory trick: one or two short sentences. */
  mnemonicMax: 240,
  /** The most parts a word is split into. A longer split is dropped, not shortened. */
  partsMax: 4,
  /** The most characters in one part, such as "bene-". */
  partMax: 20,
  /** The most characters in what a part means, such as "tốt". */
  partMeaningMax: 40,
  /** The most collocations sent back. */
  collocationsMax: 5,
  /** The most characters in one collocation: a few words, such as "make a decision". */
  collocationMax: 40,
}

/** The messages the memory-aid route answers with when it cannot help. Shown to the user. */
export const MEMORY_AID_MESSAGES = {
  /** 422: the term is not something Penny can find a memory aid for. */
  notAWord:
    'That does not look like an English word or phrase, so Penny cannot suggest a memory aid. Check the spelling and try again.',
  /** 422: the AI declined to answer for this term. */
  declined: 'Penny cannot suggest a memory aid for that one. Try another word.',
  /** 502: the AI answered, but not with something usable. */
  badAnswer: 'Penny could not think of a memory aid for this word. Try again in a moment.',
}

/** One piece of a word, such as `bene-` meaning "tốt". */
export interface WordPart {
  /** As it is spelled in the word, with a hyphen where it joins the rest: "bene-", "-ion". */
  part: string
  /** What it means, in Vietnamese. */
  meaning: string
}

/** What Penny suggests to help the learner remember a word. Any part may be empty. */
export interface MemoryAid {
  /** A sound-alike or a vivid picture, usually in Vietnamese. Empty when she had none. */
  mnemonic: string
  /** The word's real parts, in order. Empty when it has no clear ones. */
  parts: WordPart[]
  /** Common word partners, such as "make a decision". */
  collocations: string[]
}

/** The text of `value` trimmed, with runs of spaces and line breaks as one space. */
function text(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

/** Cuts `value` to at most `max` characters, counted as PostgreSQL counts them. */
function clamp(value: string, max: number): string {
  return countCharacters(value) <= max ? value : Array.from(value).slice(0, max).join('').trimEnd()
}

/** Text as it is compared: no difference of case, spacing or how accents are stored. */
function normalise(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()
}

/**
 * A word part is letters with a hyphen where it joins the rest of the word: "bene-", "-vol-",
 * "dict". No spaces, digits or other marks.
 */
const PART_SHAPE = /^-?\p{Script=Latin}+-?$/u

/**
 * The parts of `term` Penny gave, or none. Made-up etymology is worse than none, so the whole
 * split is dropped at the first sign of trouble rather than repaired: a piece that is not shaped
 * like a word part, has no meaning, is not spelled in the word (Penny is asked to write each
 * part as it appears in this word), or is the whole word; a split into a single part; or more
 * parts than the notes have room for.
 */
function readParts(value: unknown, term: string): WordPart[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > MEMORY_AID_LIMITS.partsMax) {
    return []
  }
  const word = normalise(term)
  const parts: WordPart[] = []
  for (const item of value as Array<{ part?: unknown; meaning?: unknown } | null>) {
    const part = text(item?.part)
    const meaning = clamp(text(item?.meaning), MEMORY_AID_LIMITS.partMeaningMax)
    const letters = normalise(part).replace(/-/g, '')
    if (
      !PART_SHAPE.test(part) ||
      countCharacters(part) > MEMORY_AID_LIMITS.partMax ||
      meaning === '' ||
      !word.includes(letters) ||
      letters === word.replace(/-/g, '')
    ) {
      return []
    }
    parts.push({ part, meaning })
  }
  return parts
}

/**
 * The collocations Penny gave: each a few words (a lone word is no collocation), short enough
 * for the notes, without repeats. A long one is dropped rather than cut, since half a phrase
 * would teach something wrong.
 */
function readCollocations(value: unknown): string[] {
  const collocations: string[] = []
  for (const item of Array.isArray(value) ? value : []) {
    const collocation = text(item)
    if (
      !collocation.includes(' ') ||
      countCharacters(collocation) > MEMORY_AID_LIMITS.collocationMax ||
      collocations.some((known) => normalise(known) === normalise(collocation))
    ) {
      continue
    }
    collocations.push(collocation)
    if (collocations.length === MEMORY_AID_LIMITS.collocationsMax) break
  }
  return collocations
}

/**
 * Reads the memory-aid answer. The API enforces its shape, but the content is still the
 * model's: text is tidied and kept within the limits, and anything doubtful is left out. Null
 * when nothing usable is left; 'not-english' when the AI judged the term not to be English.
 */
export function readMemoryAid(json: string, term: string): MemoryAid | 'not-english' | null {
  let parsed: Record<string, unknown> | null
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  if (parsed.isEnglish === false) return 'not-english'

  const aid: MemoryAid = {
    mnemonic: clamp(text(parsed.mnemonic), MEMORY_AID_LIMITS.mnemonicMax),
    parts: readParts(parsed.parts, term),
    collocations: readCollocations(parsed.collocations),
  }
  if (aid.mnemonic === '' && aid.parts.length === 0 && aid.collocations.length === 0) return null
  return aid
}
