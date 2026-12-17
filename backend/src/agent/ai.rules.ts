/**
 * The features that ask the AI, as they are named in the `ai_usage` table and the server log.
 * One name per kind of call, so the cost of each feature can be told apart.
 */
export const AI_FEATURES = [
  'chat',
  'check',
  'fill',
  'memory-aid',
  'practice-questions',
  'grade-sentence',
  'compare',
  'focus',
  'story',
  'talk',
  'talk-grade',
] as const
export type AiFeature = (typeof AI_FEATURES)[number]

/** What the AI layer uses when backend/.env says nothing else. */
export const AI_DEFAULTS = {
  /**
   * The model behind Penny (AI_MODEL): Claude Haiku, the fast and inexpensive one, which suits
   * short chat answers, proof-reading and the small writing jobs of the review.
   */
  model: 'claude-haiku-5-5',
  /**
   * How many AI calls one user may make in a day (AI_DAILY_CALL_LIMIT; 0 means no limit).
   * A busy day of reviewing, writing words and chatting stays well under it; it is there so
   * one account cannot run up the bill.
   */
  dailyCalls: 200,
  /**
   * How long one request may take before the client gives up, in milliseconds. The slowest
   * calls (a story at medium effort) take well under this; without it the SDK waits minutes.
   */
  timeoutMs: 60_000,
  /**
   * How many times the client retries a request that failed in a way worth retrying (busy,
   * overloaded, a dropped connection, a timeout). The SDK waits a little between tries.
   */
  maxRetries: 2,
}

/** What the AI routes answer when the AI cannot. Full sentences, shown to the user. */
export const AI_MESSAGES = {
  unavailable: 'The helper is not available right now.',
  busy: 'The helper is busy. Try again in a moment.',
  noAnswer: 'The helper could not answer.',
  /** 429, when the user has made their AI calls for the day. */
  dailyLimit: 'Penny has helped you a lot today and needs a rest. She will be back tomorrow.',
}
