import type { Progress, ProgressStats } from '../types/progress.ts'
import { json, request } from './http.ts'

/**
 * `?tz=<the browser's time zone>`, so the server starts and ends each day where the learner
 * does. Empty when the browser does not say (the server then uses its own).
 */
function timeZoneQuery(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return zone ? `?tz=${encodeURIComponent(zone)}` : ''
}

/** The progress API: daily goal, streak and statistics. Every function rejects with an `ApiError`. */
export const progressApi = {
  /** The goal, the words reviewed today, the streaks and the last 7 days. */
  get: () => request<Progress>(`/api/progress${timeZoneQuery()}`),

  /**
   * Sets the daily goal (a whole number from 1 to 200) and answers with the progress counted
   * against it. Rejects with status 400 for any other goal.
   */
  setGoal: (goal: number) =>
    request<Progress>(`/api/progress/goal${timeZoneQuery()}`, json('PUT', { goal })),

  /** Everything the statistics page shows. */
  stats: () => request<ProgressStats>(`/api/progress/stats${timeZoneQuery()}`),
}
