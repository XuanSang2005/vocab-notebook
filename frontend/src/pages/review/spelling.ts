import type { Word } from '../../types/word.ts'

/**
 * Marking a typed answer fairly: a small spelling slip still counts as knowing the word.
 *
 * Never counted at all: case, spaces around and between words, accents (an answer without
 * them is as good as one with them), curly or straight apostrophes, and a hyphen against a
 * space ("well-known" / "well known"). A verb may be typed with or without a leading "to "
 * and a noun with or without "a ", "an " or "the " (see `looseForm`).
 *
 * Beyond that, an answer a few letters off is `close` (see `allowedSlips`), unless it is, or
 * is nearer to, another word of the notebook: "affect" is never a slip for "effect" when
 * both are in it. Words that are not in the notebook cannot be told apart from slips: with
 * only "effect" noted, "affect" is close. Telling those apart would need a dictionary.
 */

/**
 * How a typed answer compares with the term:
 * - `exact`: the term, apart from what never counts (see the top of this file).
 * - `close`: a small slip (see `allowedSlips`). Counts as right, but the learner is shown the
 *   spelling, and spaced repetition gives it at most Hard.
 * - `wrong`: anything else. An empty answer ("I don't know") is always wrong.
 */
export type TypedGrade = 'exact' | 'close' | 'wrong'

/** A word as grading needs it: the parts of speech change which leading words may go. */
export type GradedWord = Pick<Word, 'term'> & Partial<Pick<Word, 'id' | 'partOfSpeech'>>

/** One character of a text as written, and as it is compared. */
interface Unit {
  raw: string
  folded: string
}

/** One stretch of a text, marked when it holds the letters that differ. */
export interface Segment {
  text: string
  wrong: boolean
}

/** Curly quotes, the modifier apostrophe, backtick, acute accent and prime: all read as '. */
const APOSTROPHES = /[‘’‛ʼ`´′]/gu
/** The hyphen and its look-alikes (en and em dashes, minus): all read as a space. */
const DASHES = /[-‐‑‒–—−]/gu

/** One character as it is compared: lower case, no accents, plain apostrophe, dash as space. */
function foldCharacter(character: string): string {
  return character
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(DASHES, ' ')
    .replace(/\s/gu, ' ')
}

/**
 * The characters of `text` that count, each with its folded form. Left out: spaces at the
 * ends, a space after another, and anything that folds to nothing (a stray accent mark).
 */
function toUnits(text: string): Unit[] {
  const units: Unit[] = []
  for (const raw of text.normalize('NFC')) {
    const folded = foldCharacter(raw)
    const previous = units.at(-1)?.folded ?? ' '
    if (folded !== '' && !(folded === ' ' && previous === ' ')) units.push({ raw, folded })
  }
  if (units.at(-1)?.folded === ' ') units.pop()
  return units
}

/** The leading words a part of speech may go without: "to" for verbs, articles for nouns. */
function droppableLead(partOfSpeech: Word['partOfSpeech']): RegExp | null {
  switch (partOfSpeech) {
    // A term noted without a part of speech that starts with "to " is nearly always a verb.
    case 'verb':
    case 'phrasal-verb':
    case null:
    case undefined:
      return /^to (?=\S)/u
    // Not for other words: "a lot" is not "lot", nor "the more the merrier" "more…".
    case 'noun':
      return /^(?:a|an|the) (?=\S)/u
    default:
      return null
  }
}

/** `units` split into the leading word that may go (with its space), if any, and the rest. */
function splitLead(units: Unit[], partOfSpeech: Word['partOfSpeech']): [Unit[], Unit[]] {
  const lead = droppableLead(partOfSpeech)?.exec(units.map((unit) => unit.folded).join(''))
  let take = 0
  for (let length = 0; lead && length < lead[0].length; take++) {
    length += units[take]!.folded.length
  }
  return [units.slice(0, take), units.slice(take)]
}

/** `text` as it is compared, without the leading word its part of speech may go without. */
export function looseForm(text: string, partOfSpeech?: Word['partOfSpeech']): string {
  return splitLead(toUnits(text), partOfSpeech)[1]
    .map((unit) => unit.folded)
    .join('')
}

/** `text` compared only apart from case and spacing, as `sameText` in quiz.ts does. */
function strictForm(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

/**
 * The table of edit distances between every start of `a` and every start of `b`: cell
 * [i][j] is how many letters must be added, dropped, changed, or swapped with the next one
 * to turn the first i items of `a` into the first j of `b` (the "optimal string alignment"
 * form of the Damerau–Levenshtein distance: a swap of two neighbours costs 1).
 */
function distanceTable(a: readonly string[], b: readonly string[]): number[][] {
  const table = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(
        table[i - 1]![j]! + 1,
        table[i]![j - 1]! + 1,
        table[i - 1]![j - 1]! + change,
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, table[i - 2]![j - 2]! + 1)
      }
      table[i]![j] = best
    }
  }
  return table
}

/**
 * How many single-letter edits turn `a` into `b`: adding, dropping or changing a letter, or
 * swapping two letters side by side ("hte" → "the" is 1). Counts characters, not UTF-16 units.
 */
export function editDistance(a: string, b: string): number {
  const left = Array.from(a)
  const right = Array.from(b)
  return distanceTable(left, right)[left.length]![right.length]!
}

/**
 * How many slips (see `editDistance`) a term of `letters` letters (spaces not counted) may
 * be typed with and still be `close`:
 *
 * | Letters | Slips | Why                                                      |
 * | ------- | ----- | -------------------------------------------------------- |
 * | 1–3     | 0     | one letter off is another word: "cat" / "car" / "cap"    |
 * | 4–8     | 1     | "recieve", "wierd", "layovr"                             |
 * | 9 and up| 2     | "neccesary", "acommodate", "seperately"                  |
 */
export function allowedSlips(letters: number): number {
  if (letters <= 3) return 0
  if (letters <= 8) return 1
  return 2
}

/**
 * How the typed `answer` compares with `word`'s term (see `TypedGrade`). `pool` is every word
 * in the notebook, when it is at hand: an answer that is another of its words, or nearer to
 * one than to the term, is `wrong`, never `close`. The word itself (same id, or same term)
 * may be in the pool.
 */
export function gradeTyped(
  answer: string,
  word: GradedWord,
  pool: readonly GradedWord[] = [],
): TypedGrade {
  const given = looseForm(answer, word.partOfSpeech)
  if (given === '') return 'wrong'

  const strictTerm = strictForm(word.term)
  const strictGiven = strictForm(answer)
  if (strictGiven === strictTerm) return 'exact'

  const target = looseForm(word.term, word.partOfSpeech)
  const others = pool.filter(
    (other) =>
      (word.id === undefined || other.id !== word.id) && strictForm(other.term) !== strictTerm,
  )
  // Typed exactly as another word is written, accents and all ("bán" when "bàn" is asked).
  if (others.some((other) => strictForm(other.term) === strictGiven)) return 'wrong'
  if (given === target) return 'exact'

  const rivals = others
    .map((other) => looseForm(other.term, other.partOfSpeech))
    .filter((form) => form !== target)
  if (rivals.includes(given)) return 'wrong'

  const letters = Array.from(target.replaceAll(' ', '')).length
  const distance = editDistance(given, target)
  if (distance > allowedSlips(letters)) return 'wrong'
  if (rivals.some((rival) => editDistance(given, rival) < distance)) return 'wrong'
  return 'close'
}

/** `units` as segments, neighbours with the same mark joined. */
function toSegments(units: Unit[], wrong: boolean[]): Segment[] {
  const segments: Segment[] = []
  units.forEach((unit, index) => {
    const mark = wrong[index] ?? false
    const last = segments.at(-1)
    if (last && last.wrong === mark) last.text += unit.raw
    else segments.push({ text: unit.raw, wrong: mark })
  })
  return segments
}

/**
 * The answer and the term cut into stretches, to show a slip: in the term, the letters the
 * answer got wrong or left out are marked; in the answer, the letters that are wrong or extra.
 * A leading word that may go (see `looseForm`) is never marked. Both are as typed, trimmed.
 */
export function spellingDiff(
  answer: string,
  word: GradedWord,
): { answer: Segment[]; term: Segment[] } {
  const [answerLead, answerRest] = splitLead(toUnits(answer), word.partOfSpeech)
  const [termLead, termRest] = splitLead(toUnits(word.term), word.partOfSpeech)
  const a = answerRest.map((unit) => unit.folded)
  const b = termRest.map((unit) => unit.folded)
  const table = distanceTable(a, b)
  const answerWrong = a.map(() => false)
  const termWrong = b.map(() => false)

  // Walk back from the end along a cheapest way of turning the answer into the term.
  let i = a.length
  let j = b.length
  while (i > 0 || j > 0) {
    const here = table[i]![j]!
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && here === table[i - 1]![j - 1]) {
      i--
      j--
    } else if (
      i > 1 &&
      j > 1 &&
      a[i - 1] === b[j - 2] &&
      a[i - 2] === b[j - 1] &&
      here === table[i - 2]![j - 2]! + 1
    ) {
      answerWrong[i - 1] = answerWrong[i - 2] = true
      termWrong[j - 1] = termWrong[j - 2] = true
      i -= 2
      j -= 2
    } else if (i > 0 && j > 0 && here === table[i - 1]![j - 1]! + 1) {
      answerWrong[--i] = true
      termWrong[--j] = true
    } else if (i > 0 && here === table[i - 1]![j]! + 1) {
      answerWrong[--i] = true
    } else {
      termWrong[--j] = true
    }
  }

  return {
    answer: toSegments(
      [...answerLead, ...answerRest],
      [...answerLead.map(() => false), ...answerWrong],
    ),
    term: toSegments([...termLead, ...termRest], [...termLead.map(() => false), ...termWrong]),
  }
}
