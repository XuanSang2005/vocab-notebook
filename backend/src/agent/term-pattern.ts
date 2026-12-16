/**
 * Words noted as patterns: "care more about A than B", "make sb do sth", "sb's cup of tea".
 * The letters and the sb/sth words are slots, filled with other words in every real sentence.
 * A gap for such a word can only ask for its fixed words: the words put in the slots belong to
 * the sentence, and no learner could guess them.
 */

/** Words that stand for a slot, compared in lower case with straight apostrophes. */
const SLOT_WORDS = new Set([
  'sb',
  'sth',
  'smb',
  'smth',
  'sbd',
  'someone',
  'somebody',
  'something',
  "sb's",
  "someone's",
  "somebody's",
  "one's",
  'oneself',
  '...',
  '…',
])

/** A token without surrounding brackets and punctuation, curly apostrophes made straight. */
function bare(token: string): string {
  return token.replace(/[‘’ʼ`´]/gu, "'").replace(/^[([{"]+|[)\]},;:!?"]+$/gu, '')
}

/** A single capital letter other than "I": "A", "B", "X". */
const isLetter = (token: string) => /^[A-HJ-Z]$/u.test(bare(token))

/**
 * The fixed parts of a pattern word, in order ("care more about A than B" → "care more about",
 * "than"), or null when the term has no slot.
 *
 * A capital letter is a slot only when the term has two of them (A and B, X and Y) or words
 * follow it ("take X into account"); so "A piece of cake" keeps its article, and "Plan B" or
 * "vitamin C" are plain words.
 */
export function patternParts(term: string): string[] | null {
  const tokens = term.trim().split(/\s+/u).filter(Boolean)
  const letters = tokens.filter((token, index) => index > 0 && isLetter(token)).length
  const isSlot = (token: string, index: number) => {
    if (SLOT_WORDS.has(bare(token).toLowerCase())) return true
    if (index === 0 || !isLetter(token)) return false
    return letters >= 2 || index < tokens.length - 1
  }

  const parts: string[] = []
  let current: string[] = []
  let slots = 0
  tokens.forEach((token, index) => {
    if (isSlot(token, index)) {
      slots++
      if (current.length > 0) parts.push(current.join(' '))
      current = []
    } else {
      current.push(token)
    }
  })
  if (current.length > 0) parts.push(current.join(' '))
  return slots > 0 && parts.length > 0 ? parts : null
}
