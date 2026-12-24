import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PreferredSolutions } from './PreferredSolutions'
import { ResultDisclosure } from './ResultDisclosure'
import { EvaluationReport } from './EvaluationReport'
import { api, ApiError } from '../lib/api'
import { readExerciseFilters } from '../lib/practice'
import type { EvaluationResponse } from '../types/api'

type RecorderStatus = 'active' | 'requesting' | 'recording' | 'evaluating' | 'complete' | 'expired' | 'failed'

interface AudioRecorderProps {
  sourceCode: string
  targetCode: string
  exerciseId: number
  sourceText: string
  timeLimitSeconds: number
  accessToken: string | null
  onPhaseChange?: (isFinished: boolean) => void
}

const scoreMetrics: Array<[keyof EvaluationResponse, string]> = [
  ['accuracy_score', 'Accuracy'],
  ['grammar_score', 'Grammar'],
  ['naturalness_score', 'Naturalness'],
  ['fluency_score', 'Fluency'],
]

function chooseMimeType() {
  const candidates = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
}

export function AudioRecorder({
  sourceCode,
  targetCode,
  exerciseId,
  sourceText,
  timeLimitSeconds,
  accessToken,
  onPhaseChange,
}: AudioRecorderProps) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const listPath = `/practice/${sourceCode}/${targetCode}/exercises`
  const { level, topics, completed } = readExerciseFilters(new URLSearchParams(search))
  const [status, setStatus] = useState<RecorderStatus>('active')
  const [remainingSeconds, setRemainingSeconds] = useState(timeLimitSeconds)
  const [feedbackLanguage, setFeedbackLanguage] = useState<'en' | 'bn'>('en')
  const [result, setResult] = useState<EvaluationResponse | null>(null)
  const [error, setError] = useState('')
  const [canRetryEvaluation, setCanRetryEvaluation] = useState(false)
  const [nextExerciseStatus, setNextExerciseStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')

  const statusRef = useRef<RecorderStatus>('active')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const intervalRef = useRef<number | null>(null)
  const startedAtRef = useRef<number>(Date.now())
  const mountedRef = useRef(false)
  const pendingRecordingRef = useRef<Blob | null>(null)
  const submissionRequestedRef = useRef(false)

  function updateStatus(newStatus: RecorderStatus) {
    statusRef.current = newStatus
    setStatus(newStatus)
    if (newStatus === 'evaluating' || newStatus === 'complete' || newStatus === 'expired' || newStatus === 'failed') {
      onPhaseChange?.(true)
    } else {
      onPhaseChange?.(false)
    }
  }

  function isRequestingMicrophone() {
    return mountedRef.current && statusRef.current === 'requesting'
  }

  function clearTimer() {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  function releaseMicrophone() {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }

  function discardRecording() {
    submissionRequestedRef.current = false
    const recorder = recorderRef.current
    recorderRef.current = null
    if (recorder) {
      recorder.onstop = null
      recorder.ondataavailable = null
      if (recorder.state !== 'inactive') recorder.stop()
    }
    releaseMicrophone()
  }

  function expireSession() {
    clearTimer()
    discardRecording()
    pendingRecordingRef.current = null
    setCanRetryEvaluation(false)
    setRemainingSeconds(0)
    setError('Time ran out before you submitted your answer. Please record a new attempt.')
    updateStatus('expired')
  }

  function hasTimeExpired() {
    return Date.now() - startedAtRef.current >= timeLimitSeconds * 1000
  }

  function startSessionTimer() {
    clearTimer()
    startedAtRef.current = Date.now()
    setRemainingSeconds(timeLimitSeconds)

    intervalRef.current = window.setInterval(() => {
      const elapsed = (Date.now() - startedAtRef.current) / 1000
      const remaining = Math.max(0, Math.ceil(timeLimitSeconds - elapsed))
      setRemainingSeconds(remaining)

      if (remaining === 0) {
        expireSession()
      }
    }, 200)
  }

  useEffect(() => {
    mountedRef.current = true
    startSessionTimer()
    return () => {
      mountedRef.current = false
      clearTimer()
      discardRecording()
      pendingRecordingRef.current = null
    }
    // The recorder is remounted for each exercise. Re-running this effect for
    // callback identity changes would restart an active countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId, timeLimitSeconds])

  async function evaluateRecording(audio: Blob) {
    if (!mountedRef.current || statusRef.current === 'evaluating') return
    clearTimer()
    pendingRecordingRef.current = audio
    setCanRetryEvaluation(false)
    setError('')
    updateStatus('evaluating')
    try {
      const evaluation = await api.evaluateExercise(
        sourceCode,
        targetCode,
        exerciseId,
        audio,
        feedbackLanguage,
        accessToken,
      )
      if (!mountedRef.current) return
      pendingRecordingRef.current = null
      setResult(evaluation)
      updateStatus('complete')
    } catch (requestError) {
      if (!mountedRef.current) return
      const canRetry = !(requestError instanceof ApiError)
        || [408, 429, 500, 502, 503, 504].includes(requestError.status)
      setCanRetryEvaluation(canRetry)
      if (!canRetry) pendingRecordingRef.current = null
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'We could not connect to speech evaluation. Please check your connection and try again.',
      )
      updateStatus('failed')
    }
  }

  function submitRecording() {
    const recorder = recorderRef.current
    if (statusRef.current !== 'recording' || recorder?.state !== 'recording' || submissionRequestedRef.current) return
    if (hasTimeExpired()) {
      expireSession()
      return
    }
    submissionRequestedRef.current = true
    clearTimer()
    recorder.stop()
  }

  async function startRecording() {
    if (statusRef.current !== 'active') return
    if (hasTimeExpired()) {
      expireSession()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('Audio recording is not supported by this browser.')
      return
    }

    updateStatus('requesting')
    setError('')
    setResult(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!isRequestingMicrophone()) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      if (hasTimeExpired()) {
        stream.getTracks().forEach((track) => track.stop())
        expireSession()
        return
      }
      streamRef.current = stream
      const mimeType = chooseMimeType()
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: BlobPart[] = []
      recorderRef.current = recorder
      submissionRequestedRef.current = false

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data)
      }

      recorder.onstop = () => {
        if (!mountedRef.current || recorderRef.current !== recorder) return
        if (!submissionRequestedRef.current) {
          expireSession()
          return
        }
        submissionRequestedRef.current = false
        const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        recorderRef.current = null
        releaseMicrophone()

        if (audio.size === 0) {
          setError('No audio was captured. Session expired.')
          updateStatus('expired')
          return
        }

        if (mountedRef.current) void evaluateRecording(audio)
      }

      recorder.start(250)
      updateStatus('recording')
    } catch (recordingError) {
      if (!isRequestingMicrophone()) return
      if (hasTimeExpired()) {
        expireSession()
        return
      }
      discardRecording()
      setError(
        recordingError instanceof DOMException && recordingError.name === 'NotAllowedError'
          ? 'Microphone permission was denied.'
          : 'Could not start the microphone.',
      )
      updateStatus('active')
    }
  }

  function handleReset() {
    clearTimer()
    discardRecording()
    pendingRecordingRef.current = null
    setCanRetryEvaluation(false)
    setError('')
    setResult(null)
    setNextExerciseStatus('idle')
    updateStatus('active')
    startSessionTimer()
  }

  function retryEvaluation() {
    const audio = pendingRecordingRef.current
    if (audio && statusRef.current === 'failed') {
      void evaluateRecording(audio)
    }
  }

  async function openNextExercise() {
    setNextExerciseStatus('loading')
    try {
      const nextId = await api.getNextExercise(sourceCode, targetCode, exerciseId, accessToken, level, topics, false, completed)
      if (!mountedRef.current) return
      if (nextId === null) {
        setNextExerciseStatus('empty')
        return
      }
      navigate(`${listPath}/${nextId}${search}`)
    } catch {
      if (mountedRef.current) setNextExerciseStatus('error')
    }
  }

  const isFinished = status === 'evaluating' || status === 'complete' || status === 'expired' || status === 'failed'

  return (
    <div className="recorder-panel">
      {!isFinished && (
        <div className="countdown-banner">
          <div className="timer-info">
            <span className="eyebrow">Session Timer</span>
            <p>Speak and submit your translation before time runs out.</p>
          </div>
          <div className={`countdown-clock ${remainingSeconds <= 5 ? 'urgent' : ''}`}>
            <strong>{remainingSeconds}</strong>
            <small>sec</small>
          </div>
          <div className="countdown-progress" aria-hidden="true">
            <div
              className={`countdown-progress-fill ${remainingSeconds <= 5 ? 'urgent' : ''}`}
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, timeLimitSeconds > 0 ? remainingSeconds / timeLimitSeconds : 0))})`,
              }}
            />
          </div>
        </div>
      )}

      {!isFinished && (
        <div className="recorder-toolbar">
          <label>
            Feedback Language
            <select
              value={feedbackLanguage}
              onChange={(event) => setFeedbackLanguage(event.target.value as 'en' | 'bn')}
              disabled={status === 'recording'}
            >
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </label>
        </div>
      )}

      {status === 'recording' && (
        <button className="record-button recording" type="button" onClick={submitRecording}>
          <span />
          Finish & Submit Answer
          <em className="recorder-wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </em>
        </button>
      )}

      {(status === 'active' || status === 'requesting') && (
        <button
          className="record-button"
          type="button"
          onClick={() => void startRecording()}
          disabled={status === 'requesting'}
        >
          <span />
          {status === 'requesting' ? 'Connecting microphone…' : '🎙️ Record Answer'}
        </button>
      )}

      {status === 'evaluating' && (
        <div className="status-message evaluation-wait" role="status" aria-atomic="true">
          <p className="evaluation-wait-title">
            <span className="evaluation-wait-dot" aria-hidden="true" />
            Evaluating your spoken answer…
          </p>
          <p className="evaluation-wait-note">
            Please allow at least 10 seconds for evaluation. It may take longer during
            busy periods. Keep this page open until your results appear.
          </p>
        </div>
      )}

      {(status === 'expired' || status === 'failed') && !result && (
        <div className={canRetryEvaluation ? 'expired-card evaluation-recovery' : 'expired-card'}>
          <div className="expired-icon" aria-hidden="true">{status === 'failed' ? '↻' : '⏱️'}</div>
          <div className="recovery-content">
            <h2>{status === 'failed'
              ? canRetryEvaluation ? 'Evaluation temporarily unavailable' : 'Evaluation unsuccessful'
              : 'Time Expired'}</h2>
            {status === 'failed' && <p className="evaluation-apology">Sorry for the interruption.</p>}
            <p>{error || 'Time ran out before you submitted your answer. Please record a new attempt.'}</p>
            {canRetryEvaluation && (
              <div className="recovery-recording-note">
                <strong>Your recording is ready to resubmit</strong>
                <p>No need to record again. Keep this page open to retain your recording.</p>
              </div>
            )}
            <div className="recovery-actions">
              <button className="button" type="button" onClick={canRetryEvaluation ? retryEvaluation : handleReset}>
                {canRetryEvaluation ? 'Resubmit recording' : 'Try again'}
              </button>
              {canRetryEvaluation && (
                <button className="button secondary" type="button" onClick={handleReset}>
                  Record again
                </button>
              )}
              {status === 'expired' && (
                <Link className="button secondary" to={`${listPath}/${exerciseId}/study${search}`}>
                  Study exercise
                </Link>
              )}
              <Link className="button secondary" to={listPath + search}>
                Back to exercises
              </Link>
            </div>
            {canRetryEvaluation && (
              <p className="recovery-discard-note">Refreshing or leaving this page will discard your recording.</p>
            )}
          </div>
        </div>
      )}

      {result && (
        <section className="evaluation-result" aria-live="polite">
          <div className={`overall-score ${result.is_valid_response ? '' : 'invalid'}`}>
            <span>
              {result.is_valid_response
                ? 'Overall Score'
                : result.recognized_translation
                ? 'Off-topic or invalid answer'
                : 'No assessable answer'}
            </span>
            <strong>{result.overall_score.toFixed(1)}</strong>
            <small>
              {result.saved
                ? 'Saved to your profile'
                : result.is_valid_response
                ? 'Log in to save your progress'
                : result.recognized_translation
                ? 'Translate the assigned sentence to earn points'
                : 'Speak in the practice language to earn points'}
            </small>
          </div>
          <div className="evaluation-answer-comparison">
            <div className="recognized-answer">
              <span>Exercise prompt</span>
              <strong lang={sourceCode}>{sourceText}</strong>
            </div>
            <div className="recognized-answer">
              <span>Detected speech</span>
              <strong>{result.recognized_translation ? `“${result.recognized_translation}”` : 'No transcript available'}</strong>
            </div>
          </div>
          <div className="score-grid">
            {scoreMetrics.map(([key, label]) => (
              <div key={key}>
                <span>{label}</span>
                <strong>{result[key] as number}</strong>
              </div>
            ))}
          </div>
          <ResultDisclosure label="Feedback">
            <div className="feedback-box">
              {result.feedback.length > 0 ? (
                <ul>
                  {result.feedback.map((problem, index) => (
                    <li key={`${index}-${problem}`}>{problem}</li>
                  ))}
                </ul>
              ) : (
                <p>
                  {feedbackLanguage === 'bn'
                    ? 'কোনো উল্লেখযোগ্য সমস্যা শনাক্ত করা যায়নি।'
                    : 'No significant problems detected.'}
                </p>
              )}
            </div>
          </ResultDisclosure>
          {result.is_valid_response && (
            <ResultDisclosure label="Preferred solutions">
              <div className="translations">
                <PreferredSolutions
                  solutions={result.preferred_solutions}
                  solutionLevels={result.preferred_solution_levels}
                  language={targetCode}
                />
              </div>
            </ResultDisclosure>
          )}
          <div className="button-row action-footer">
            {result.is_valid_response && nextExerciseStatus !== 'empty' && (
              <button className="button" type="button" disabled={nextExerciseStatus === 'loading'} onClick={() => void openNextExercise()}>
                {nextExerciseStatus === 'loading' ? 'Finding next exercise…' : 'Next exercise →'}
              </button>
            )}
            <button
              className={result.is_valid_response ? 'button secondary' : 'button'}
              type="button"
              disabled={nextExerciseStatus === 'loading'}
              onClick={handleReset}
            >
              Practice Again
            </button>
            {!result.is_valid_response && (
              <Link className="button secondary" to={`${listPath}/${exerciseId}/study${search}`}>
                Study Exercise
              </Link>
            )}
            {result.saved && (
              <Link className="button secondary" to={`${listPath}/${exerciseId}/result${search}`}>
                View saved result
              </Link>
            )}
            <Link className="button secondary" to={listPath + search}>
              All Exercises
            </Link>
          </div>
          {accessToken && (
            <EvaluationReport evaluation={result} exercisePrompt={sourceText} accessToken={accessToken} />
          )}
          {nextExerciseStatus === 'empty' && (
            <p className="status-message" role="status">
              {level || topics.length > 0
                ? 'There are no more exercises matching your filters.'
                : result.saved ? 'All exercises for this language completed.' : 'You’ve reached the last public exercise.'}
            </p>
          )}
          {nextExerciseStatus === 'error' && (
            <p className="status-message error" role="status">Could not find the next exercise. Please try again.</p>
          )}
        </section>
      )}
    </div>
  )
}
