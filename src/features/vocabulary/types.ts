/** One vocabulary entry the user has noted. */
export interface Word {
  id: string
  term: string
  meaning: string
  example?: string
  tags: string[]
  /** ISO 8601 timestamp */
  createdAt: string
}
