/** Every URL in the app, in one place. Build links from these instead of writing paths by hand. */
export const paths = {
  landing: '/',
  login: '/login',
  /** The sign-in page, told which notebook page to open once the person is signed in. */
  loginThenOpen: (next: string) => `/login?next=${encodeURIComponent(next)}`,
  notebook: '/app',
  topic: (id: string) => `/app/topics/${id}`,
  /** The "topic" that holds every word without one. */
  unsorted: '/app/topics/unsorted',
  word: (id: string) => `/app/words/${id}`,
  editWord: (id: string) => `/app/words/${id}/edit`,
  /** A test on the words that are due (spaced repetition), or on one topic. */
  review: '/app/review',
  /** A test on one topic's words. `id` is a topic's id, or `unsorted`. */
  reviewTopic: (id: string) => `/app/review?topic=${encodeURIComponent(id)}`,
  /** A review of a few due words through a short story Penny writes (pages/review/story.ts). */
  reviewStory: '/app/review/story',
  /** "Talk with Penny": her questions, answered with a few due words (pages/review/talk.ts). */
  reviewTalk: '/app/review/talk',
  /** The words answered wrongly lately, to look over and review again. */
  missed: '/app/review/missed',
  /**
   * A review of the words answered wrongly in the last `days` days, of every word or of one
   * topic (`topic` is a topic's id, or `unsorted`).
   */
  reviewMissed: (days: number, topic?: string) =>
    `/app/review?missed=${days}${topic ? `&topic=${encodeURIComponent(topic)}` : ''}`,
  /** The learner's statistics: reviews per day, right answers, where the words stand. */
  stats: '/app/stats',
  /** The topics that were shared, for anyone to read. */
  library: '/app/library',
  /** One shared topic, read-only. `id` is the topic's id. */
  libraryTopic: (id: string) => `/app/library/${id}`,
  /**
   * Adds a word picked up elsewhere: from the bookmarklet (`term`, `context`, `url`, `title`)
   * or the Share menu (`text`, `title`, `url`). See pages/capture/capture.ts.
   */
  capture: '/app/capture',
  /** How to set up the bookmarklet that saves words from any web page. */
  captureSetup: '/app/capture/setup',
}
