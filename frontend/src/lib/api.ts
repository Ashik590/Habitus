import type { AccessTokenResponse, CefrLevel, EvaluationReportSubmission, EvaluationResponse, Exercise, ExerciseHistoryResponse, ExerciseListResponse, ExerciseStudy, FeedbackReceipt, FeedbackSubmission, GoogleAuthResponse, GoogleLoginRequest, GoogleSignInConfig, PracticeActivity, RegistrationRequest, SavedEvaluation, Statistics, User } from '../types/api'

// Keep the frontend and API on the same site in development so SameSite cookies work.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export function resolveMediaUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  const origin = API_BASE_URL.startsWith('http')
    ? new URL(API_BASE_URL).origin
    : window.location.origin
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`
}

export class ApiError extends Error {
  status: number
  retryAfterSeconds: number | null

  constructor(status: number, message: string, retryAfterSeconds: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

type RefreshHandler = () => Promise<string | null>

let refreshHandler: RefreshHandler | null = null
let activeRefresh: Promise<string | null> | null = null

export function setRefreshHandler(handler: RefreshHandler | null) {
  refreshHandler = handler
}

async function refreshAccessToken() {
  if (!refreshHandler) return null
  if (!activeRefresh) {
    activeRefresh = refreshHandler().finally(() => {
      activeRefresh = null
    })
  }
  return activeRefresh
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string | null,
  hasRetried = false,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (response.status === 401 && accessToken && !hasRetried) {
    const renewedToken = await refreshAccessToken()
    if (renewedToken) return request<T>(path, options, renewedToken, true)
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`
    try {
      const body = (await response.json()) as {
        detail?: string | Array<{ msg?: string }>
      }
      if (typeof body.detail === 'string') {
        message = body.detail
      } else if (Array.isArray(body.detail)) {
        const validationMessage = body.detail.find((item) => item.msg)?.msg
        if (validationMessage) {
          message = validationMessage.replace(/^Value error,\s*/i, '')
        }
      }
    } catch {
      // The server did not return a JSON error body.
    }
    const retryAfterHeader = response.headers.get('Retry-After')
    const parsedRetryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : Number.NaN
    throw new ApiError(
      response.status,
      message,
      Number.isFinite(parsedRetryAfter) ? parsedRetryAfter : null,
    )
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

let activeGoogleConfig: Promise<GoogleSignInConfig> | null = null

function exerciseFilterParams(level: CefrLevel | undefined, topics: readonly string[]) {
  const params = new URLSearchParams()
  if (level) params.set('level', level)
  for (const topic of topics) params.append('topic', topic)
  return params
}

export const api = {
  submitFeedback: (feedback: FeedbackSubmission, token: string) => request<FeedbackReceipt>('/feedback', {
    method: 'POST', body: JSON.stringify(feedback),
  }, token),
  reportEvaluation: (report: EvaluationReportSubmission, token: string) => request<FeedbackReceipt>('/feedback/evaluation-reports', {
    method: 'POST', body: JSON.stringify(report),
  }, token),
  register: (registration: RegistrationRequest) => request<User>('/auth/register', {
    method: 'POST', body: JSON.stringify(registration),
  }),
  login: (username: string, password: string) => request<AccessTokenResponse>('/auth/login', {
    method: 'POST', body: JSON.stringify({ username, password }),
  }),
  getGoogleSignInConfig: () => {
    if (!activeGoogleConfig) {
      activeGoogleConfig = request<GoogleSignInConfig>('/auth/google/config', { cache: 'no-store' })
        .finally(() => { activeGoogleConfig = null })
    }
    return activeGoogleConfig
  },
  loginWithGoogle: (submission: GoogleLoginRequest) => request<GoogleAuthResponse>('/auth/google', {
    method: 'POST', body: JSON.stringify(submission),
  }),
  refreshToken: () => request<AccessTokenResponse>('/auth/refresh', {
    method: 'POST',
  }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  getCurrentUser: (token: string) => request<User>('/users/me', {}, token),
  getPracticeActivity: (token: string, year?: number) => request<PracticeActivity>(
    `/users/me/activity${year === undefined ? '' : `?year=${year}`}`, {}, token,
  ),
  getExerciseHistory: (token: string, offset = 0, limit = 10) => request<ExerciseHistoryResponse>(`/users/me/exercise-history?limit=${limit}&offset=${offset}`, {}, token),
  updatePracticeLanguages: (nativeLanguageCode: string, targetLanguageCode: string, token: string) => request<User>('/users/me/practice-languages', {
    method: 'PATCH', body: JSON.stringify({ native_language_code: nativeLanguageCode, target_language_code: targetLanguageCode }),
  }, token),
  uploadProfilePicture: (picture: File, token: string) => {
    const form = new FormData()
    form.append('picture', picture, picture.name)
    return request<User>('/users/me/profile-picture', {
      method: 'POST',
      body: form,
    }, token)
  },
  removeProfilePicture: (token: string) => request<User>('/users/me/profile-picture', {
    method: 'DELETE',
  }, token),
  getExercises: (
    sourceCode: string,
    targetCode: string,
    token?: string | null,
    level?: CefrLevel,
    offset = 0,
    limit = token ? 50 : 20,
    topics: readonly string[] = [],
    completed?: boolean,
  ) => {
    const params = exerciseFilterParams(level, topics)
    if (token && completed !== undefined) params.set('completed', String(completed))
    if (offset > 0) params.append('offset', String(offset))
    params.append('limit', String(limit))
    const query = params.toString() ? `?${params.toString()}` : ''
    return request<ExerciseListResponse>(
      `/practice/${sourceCode}/${targetCode}/exercises${query}`,
      {},
      token,
    )
  },
  getExercise: (sourceCode: string, targetCode: string, id: string, token?: string | null) => request<Exercise>(`/practice/${sourceCode}/${targetCode}/exercises/${id}`, {}, token),
  getNextExercise: (sourceCode: string, targetCode: string, id: number, token?: string | null, level?: CefrLevel, topics: readonly string[] = [], includeCompleted = false, completed?: boolean) => {
    const params = exerciseFilterParams(level, topics)
    if (includeCompleted) params.set('include_completed', 'true')
    if (token && completed !== undefined) params.set('completed', String(completed))
    const query = params.size ? `?${params.toString()}` : ''
    return request<number | null>(`/practice/${sourceCode}/${targetCode}/exercises/${id}/next${query}`, {}, token)
  },
  studyExercise: (sourceCode: string, targetCode: string, id: string, token?: string | null) => request<ExerciseStudy>(`/practice/${sourceCode}/${targetCode}/exercises/${id}/study`, {}, token),
  getSavedResult: (sourceCode: string, targetCode: string, id: string, token: string) => request<SavedEvaluation>(`/practice/${sourceCode}/${targetCode}/exercises/${id}/result`, {}, token),
  getStatistics: (sourceCode: string, targetCode: string, token: string) => request<Statistics>(`/users/me/practice/${sourceCode}/${targetCode}/statistics`, {}, token),
  evaluateExercise: (
    sourceCode: string,
    targetCode: string,
    exerciseId: number,
    audio: Blob,
    feedbackLanguage: 'en' | 'bn',
    token?: string | null,
  ) => {
    const extension = audio.type.includes('ogg') ? 'ogg' : audio.type.includes('mp4') ? 'm4a' : 'webm'
    const form = new FormData()
    form.append('audio', audio, `answer.${extension}`)
    form.append('feedback_language', feedbackLanguage)
    return request<EvaluationResponse>(`/practice/${sourceCode}/${targetCode}/exercises/${exerciseId}/evaluate`, {
      method: 'POST',
      body: form,
    }, token)
  },
}
