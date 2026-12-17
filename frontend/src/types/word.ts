/**
 * Words as the API sends and takes them, and the limits it enforces (forms check the same ones
 * so errors show before saving). They are shared with the server in @inkling/shared
 * (shared/src/word.ts); this file keeps the old import path.
 */
export {
  type ImportResult,
  PARTS_OF_SPEECH,
  type PartOfSpeech,
  type SkippedWord,
  WORD_LIMITS,
  type Word,
  type WordImport,
  type WordInput,
} from '@inkling/shared'
