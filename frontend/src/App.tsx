import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useAuth } from './auth/useAuth'
import { Layout } from './components/Layout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AboutPage } from './pages/AboutPage'
import { ExercisePage } from './pages/ExercisePage'
import { ExerciseStudyPage } from './pages/ExerciseStudyPage'
import { ExerciseResultPage } from './pages/ExerciseResultPage'
import { ExercisesPage } from './pages/ExercisesPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { HomePage } from './pages/HomePage'
import { LanguagesPage } from './pages/LanguagesPage'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { TopicsPage } from './pages/TopicsPage'
import { BENGALI_CODE, hasBengaliPractice } from './lib/practice'

function BengaliPracticeRoutes() {
  const { sourceCode, targetCode } = useParams()
  const { search } = useLocation()
  const { user, isInitializing } = useAuth()

  if (isInitializing) return <p className="status-message">Loading practice…</p>
  if (user && !hasBengaliPractice(user)) return <Navigate to={`/profile${search}`} replace />
  if (sourceCode !== BENGALI_CODE || targetCode === BENGALI_CODE) {
    return <Navigate to={`/practice${search}`} replace />
  }
  return <Outlet />
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="feedback" element={<FeedbackPage />} />
        <Route path="topics" element={<TopicsPage />} />
        <Route path="practice" element={<LanguagesPage />} />
        <Route path="practice/:sourceCode/:targetCode/exercises" element={<BengaliPracticeRoutes />}>
          <Route index element={<ExercisesPage />} />
          <Route path=":exerciseId" element={<ExercisePage />} />
          <Route path=":exerciseId/study" element={<ExerciseStudyPage />} />
        </Route>
        <Route path="languages" element={<Navigate to="/practice" replace />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="practice/:sourceCode/:targetCode/exercises/:exerciseId/result" element={<ExerciseResultPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
