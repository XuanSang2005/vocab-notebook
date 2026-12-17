import { Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { readStoredSession } from './api/auth.ts'
import { AppErrorBoundary } from './components/ErrorBoundary.tsx'
import { whenIdle } from './components/lazyPage.ts'
import { FullPageLoading } from './components/Loading.tsx'
import { RequireSignIn } from './components/RequireSignIn.tsx'
import {
  AppShell,
  CapturePage,
  CaptureSetupPage,
  HomePage,
  LandingPage,
  LibraryPage,
  LibraryTopicPage,
  LoginPage,
  MissedPage,
  NotFoundPage,
  preloadPageFor,
  PrepareReview,
  ReviewPage,
  StatsPage,
  StoryReviewPage,
  TalkReviewPage,
  TopicPage,
  WordDetailPage,
  WordFormPage,
} from './pages/lazyPages.ts'
import { paths } from './routes.ts'

/**
 * App shell. Decides which page to show; pages hold their own content.
 * Everything except the landing and sign-in pages is drawn inside <AppShell />.
 * The notebook pages need a signed-in person (<RequireSignIn />); the library is open to all.
 *
 * Each page's code is downloaded when it is first opened (pages/lazyPages.ts). Until the top
 * bar has arrived the window shows plain paper; after that, AppShell waits for a page under its
 * own top bar. A page that breaks shows a message instead of blanking the window
 * (components/ErrorBoundary.tsx).
 */
export function App() {
  usePreloadLikelyNext()
  return (
    <AppErrorBoundary>
      <Suspense fallback={<FullPageLoading />}>
        <Routes>
          <Route path={paths.landing} element={<LandingPage />} />
          <Route path={paths.login} element={<LoginPage />} />
          <Route element={<AppShell />}>
            <Route element={<RequireSignIn />}>
              {/* Penny writes the next review's questions while the learner is elsewhere. */}
              <Route element={<PrepareReview />}>
                <Route path={paths.notebook} element={<HomePage />} />
                <Route path={paths.topic(':id')} element={<TopicPage />} />
                <Route path={paths.word(':id')} element={<WordDetailPage />} />
                <Route path={paths.editWord(':id')} element={<WordFormPage />} />
                <Route path={paths.review} element={<ReviewPage />} />
                <Route path={paths.missed} element={<MissedPage />} />
                <Route path={paths.reviewStory} element={<StoryReviewPage />} />
                <Route path={paths.reviewTalk} element={<TalkReviewPage />} />
                <Route path={paths.capture} element={<CapturePage />} />
                <Route path={paths.captureSetup} element={<CaptureSetupPage />} />
                <Route path={paths.stats} element={<StatsPage />} />
              </Route>
            </Route>
            <Route path={paths.library} element={<LibraryPage />} />
            <Route path={paths.libraryTopic(':id')} element={<LibraryTopicPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  )
}

/**
 * Once the page being shown has settled, downloads the one the person most likely opens next,
 * so it appears at once: from the landing page the sign-in page (or the notebook, for someone
 * already signed in), and from the sign-in page the page it will send them to.
 */
function usePreloadLikelyNext() {
  const { pathname, search } = useLocation()
  useEffect(() => {
    if (pathname === paths.landing) {
      return whenIdle(() => preloadPageFor(readStoredSession() ? paths.notebook : paths.login))
    }
    if (pathname === paths.login) {
      const next = new URLSearchParams(search).get('next') ?? paths.notebook
      return whenIdle(() => preloadPageFor(next.split(/[?#]/)[0]))
    }
  }, [pathname, search])
}
