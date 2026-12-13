/** One word of an import that was not added, and why (one of IMPORT_SKIP_REASONS). */
export interface SkippedWord {
  term: string
  reason: string
}

/** The answer of POST /api/words/import. */
export interface ImportResult {
  /** How many words were added. */
  created: number
  /** The words that were left out, in the order they were sent. */
  skipped: SkippedWord[]
}
