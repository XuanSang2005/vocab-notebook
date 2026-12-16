import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell.tsx'
import { RequireSignIn } from './components/RequireSignIn.tsx'
import { CapturePage } from './pages/capture/CapturePage.tsx'
import { CaptureSetupPage } from './pages/capture/CaptureSetupPage.tsx'
import { HomePage } from './pages/home/HomePage.tsx'
import { LibraryPage } from './pages/library/LibraryPage.tsx'
import { LibraryTopicPage } from './pages/library/LibraryTopicPage.tsx'
import { LandingPage } from './pages/landing/LandingPage.tsx'
import { LoginPage } from './pages/login/LoginPage.tsx'
import { NotFoundPage } from './pages/not-found/NotFoundPage.tsx'
import { MissedPage } from './pages/review/MissedPage.tsx'
import { PrepareReview } from './pages/review/PrepareReview.tsx'
import { ReviewPage } from './pages/review/ReviewPage.tsx'
import { StoryReviewPage } from './pages/review/StoryReviewPage.tsx'
import { TalkReviewPage } from './pages/review/TalkReviewPage.tsx'
import { StatsPage } from './pages/stats/StatsPage.tsx'
import { TopicPage } from './pages/topic/TopicPage.tsx'
import { WordDetailPage } from './pages/word-detail/WordDetailPage.tsx'
import { WordFormPage } from './pages/word-form/WordFormPage.tsx'
import { paths } from './routes.ts'

/**
 * App shell. Decides which page to show; pages hold their own content.
 * Everything except the landing and sign-in pages is drawn inside <AppShell />.
 * The notebook pages need a signed-in person (<RequireSignIn />); the library is open to all.
 */
export function App() {
  return (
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
  )
}
