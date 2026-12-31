export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'

export interface Language {
  code: string
  name: string
  bengali_name: string
}

export interface User {
  user_id: string
  name: string
  username: string
  email: string | null
  is_active: boolean
  profile_picture_url: string | null
  native_language: Language
  target_language: Language
}

export interface RegistrationRequest {
  name: string
  username: string
  password: string
  native_language_code: string
  target_language_code: string
}

export interface AccessTokenResponse {
  access_token: string
  token_type: string
}

export interface GoogleLoginRequest {
  credential: string
  registration?: { name: string; username: string }
}

export interface GoogleSetupResponse {
  status: 'signup_required'
  name: string
  email: string
}

export type GoogleAuthResponse = (AccessTokenResponse & { status: 'authenticated' }) | GoogleSetupResponse
export type GoogleLoginResult = { status: 'authenticated'; user: User } | GoogleSetupResponse

export interface GoogleSignInConfig {
  client_id: string | null
  nonce: string | null
}

export interface ExerciseSummary {
  exercise_id: number
  title: string
  level: CefrLevel
  time_limit_seconds: number
  is_public: boolean
  is_locked: boolean
  completed: boolean
  overall_score: number | null
}

export interface Exercise extends ExerciseSummary {
  source_text: string
  topic_name?: string | null
}

export interface ExerciseStudy extends Pick<Exercise, 'exercise_id' | 'title' | 'level' | 'topic_name' | 'source_text' | 'time_limit_seconds'> {
  preferred_solutions: string[]
  preferred_solution_levels?: Record<string, CefrLevel> | null
}

export interface ExerciseListResponse {
  items: ExerciseSummary[]
  total: number
  limit: number
  offset: number
}

export interface LevelStatistics {
  level: CefrLevel
  current_score: number | null
  exercises_completed: number
  exercises_available: number
}

export interface DimensionAverages {
  accuracy: number | null
  grammar: number | null
  naturalness: number | null
  fluency: number | null
}

export interface Statistics {
  source_language: string
  target_language: string
  exercises_completed: number
  level_scores: LevelStatistics[]
  dimension_averages: DimensionAverages
}

export interface EvaluationResponse {
  exercise_id: number
  is_valid_response: boolean
  recognized_translation: string
  accuracy_score: number
  grammar_score: number
  naturalness_score: number
  fluency_score: number
  overall_score: number
  feedback: string[]
  recommended_translations: string[]
  preferred_solutions: string[]
  preferred_solution_levels?: Record<string, CefrLevel> | null
  saved: boolean
}

export interface SavedEvaluation {
  exercise_id: number
  title: string
  topic_name?: string | null
  level: CefrLevel
  source_text: string
  time_limit_seconds: number
  preferred_solutions: string[]
  preferred_solution_levels?: Record<string, CefrLevel> | null
  recognized_translation: string | null
  feedback: string[] | null
  completed_at: string | null
  accuracy_score: number
  grammar_score: number
  naturalness_score: number
  fluency_score: number
  overall_score: number
}

export interface ExerciseHistoryItem {
  exercise_id: number
  title: string
  level: CefrLevel
  source_language_code: string
  source_language_name: string
  target_language_code: string
  target_language_name: string
  overall_score: number
  completed_at: string | null
}

export interface ExerciseHistoryResponse {
  items: ExerciseHistoryItem[]
  total: number
  limit: number
  offset: number
}

export interface PracticeActivity {
  year: number
  today: string
  timezone: string
  available_years: number[]
  days: Array<{ activity_date: string; completed_attempts: number }>
  total_attempts: number
  active_days: number
  current_streak: number
  longest_streak: number
}

export type FeedbackCategory = 'suggestion' | 'bug' | 'evaluation' | 'other'

export interface FeedbackSubmission {
  category: FeedbackCategory
  message: string
  anonymous: boolean
}

export interface FeedbackReceipt {
  feedback_id: string
}

export interface EvaluationReportSubmission extends Pick<EvaluationResponse,
  'exercise_id' | 'recognized_translation' | 'is_valid_response' |
  'accuracy_score' | 'grammar_score' | 'naturalness_score' | 'fluency_score' |
  'overall_score' | 'feedback'> {
  exercise_prompt: string
  message: string
}

