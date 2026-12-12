import type { PartOfSpeech } from '../../types/word.ts'

/** A part of speech as it is written for people: "phrasal verb", not "phrasal-verb". */
export function partOfSpeechLabel(partOfSpeech: PartOfSpeech): string {
  return partOfSpeech.replace('-', ' ')
}

/** The short form a dictionary prints beside a headword, for tight places such as a list row. */
const SHORT: Record<PartOfSpeech, string> = {
  noun: 'n.',
  verb: 'v.',
  adjective: 'adj.',
  adverb: 'adv.',
  pronoun: 'pron.',
  preposition: 'prep.',
  conjunction: 'conj.',
  interjection: 'interj.',
  phrase: 'phr.',
  idiom: 'idiom',
  'phrasal-verb': 'phr. v.',
  other: 'other',
}

export function partOfSpeechShort(partOfSpeech: PartOfSpeech): string {
  return SHORT[partOfSpeech]
}
