import { matchPath } from 'react-router'
import { lazyPage, type LazyPage } from '../components/lazyPage.ts'
import { paths } from '../routes.ts'

/*
 * Every page of the app, each in a file of its own that is downloaded when the page is first
 * opened (see components/lazyPage.ts). A visitor of the landing page gets the landing page, not
 * the review, the statistics and the sign-in page's mascots. The service worker still saves all
 * of them on install (vite-plugins/serviceWorker.ts lists every file of the build), so the
 * installed app opens any page offline.
 */

export const LandingPage = lazyPage(() => import('./landing/LandingPage.tsx'), 'LandingPage')
export const LoginPage = lazyPage(() => import('./login/LoginPage.tsx'), 'LoginPage')

/** The top bar around every notebook page; also its own file, as the landing page has none. */
export const AppShell = lazyPage(() => import('../components/AppShell.tsx'), 'AppShell')
/** Around the notebook pages (not a page itself); it brings much of the review's code. */
export const PrepareReview = lazyPage(() => import('./review/PrepareReview.tsx'), 'PrepareReview')

export const HomePage = lazyPage(() => import('./home/HomePage.tsx'), 'HomePage')
export const TopicPage = lazyPage(() => import('./topic/TopicPage.tsx'), 'TopicPage')
export const WordDetailPage = lazyPage(
  () => import('./word-detail/WordDetailPage.tsx'),
  'WordDetailPage',
)
export const WordFormPage = lazyPage(() => import('./word-form/WordFormPage.tsx'), 'WordFormPage')
export const ReviewPage = lazyPage(() => import('./review/ReviewPage.tsx'), 'ReviewPage')
export const MissedPage = lazyPage(() => import('./review/MissedPage.tsx'), 'MissedPage')
export const StoryReviewPage = lazyPage(
  () => import('./review/StoryReviewPage.tsx'),
  'StoryReviewPage',
)
export const TalkReviewPage = lazyPage(
  () => import('./review/TalkReviewPage.tsx'),
  'TalkReviewPage',
)
export const CapturePage = lazyPage(() => import('./capture/CapturePage.tsx'), 'CapturePage')
export const CaptureSetupPage = lazyPage(
  () => import('./capture/CaptureSetupPage.tsx'),
  'CaptureSetupPage',
)
export const StatsPage = lazyPage(() => import('./stats/StatsPage.tsx'), 'StatsPage')
export const LibraryPage = lazyPage(() => import('./library/LibraryPage.tsx'), 'LibraryPage')
export const LibraryTopicPage = lazyPage(
  () => import('./library/LibraryTopicPage.tsx'),
  'LibraryTopicPage',
)
export const NotFoundPage = lazyPage(() => import('./not-found/NotFoundPage.tsx'), 'NotFoundPage')

/** Which page each address shows, as in App.tsx. Anything else is the not-found page. */
const PAGES: [pattern: string, page: LazyPage][] = [
  [paths.landing, LandingPage],
  [paths.login, LoginPage],
  [paths.notebook, HomePage],
  [paths.topic(':id'), TopicPage],
  [paths.word(':id'), WordDetailPage],
  [paths.editWord(':id'), WordFormPage],
  [paths.review, ReviewPage],
  [paths.missed, MissedPage],
  [paths.reviewStory, StoryReviewPage],
  [paths.reviewTalk, TalkReviewPage],
  [paths.capture, CapturePage],
  [paths.captureSetup, CaptureSetupPage],
  [paths.stats, StatsPage],
  [paths.library, LibraryPage],
  [paths.libraryTopic(':id'), LibraryTopicPage],
]

/** The pages that need a signed-in person, drawn inside `PrepareReview` (see App.tsx). */
const NOTEBOOK_PAGES = new Set([
  HomePage,
  TopicPage,
  WordDetailPage,
  WordFormPage,
  ReviewPage,
  MissedPage,
  StoryReviewPage,
  TalkReviewPage,
  CapturePage,
  CaptureSetupPage,
  StatsPage,
])

/**
 * Starts downloading what the page at `pathname` needs: the page, and what is drawn around it
 * (the top bar, and `PrepareReview` for a notebook page). Called before the first render, so
 * they arrive together instead of one after the other; and for the page a person is likely to
 * open next.
 */
export function preloadPageFor(pathname: string): void {
  const page = PAGES.find(([pattern]) => matchPath(pattern, pathname))?.[1] ?? NotFoundPage
  if (page !== LandingPage && page !== LoginPage) AppShell.preload()
  if (NOTEBOOK_PAGES.has(page)) PrepareReview.preload()
  page.preload()
}
