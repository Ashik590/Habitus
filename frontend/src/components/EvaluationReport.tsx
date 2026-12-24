import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { api } from '../lib/api'
import type { EvaluationResponse } from '../types/api'
import './EvaluationReport.css'

interface EvaluationReportProps {
  evaluation: EvaluationResponse
  exercisePrompt: string
  accessToken: string
}

const messageLimit = 1000

function isOutsideRect(clientX: number, clientY: number, rect: DOMRect) {
  return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
}

export function EvaluationReport({ evaluation, exercisePrompt, accessToken }: EvaluationReportProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const submittingRef = useRef(false)
  const mountedRef = useRef(false)
  const pointerDownOutsideRef = useRef(false)
  const headingId = useId()
  const descriptionId = useId()
  const messageId = useId()
  const hintId = useId()
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return
      setClosing(false)
      if (dialogRef.current?.open) dialogRef.current.close()
    }, 220)
    return () => { window.clearTimeout(timer) }
  }, [closing])

  function openDialog() {
    if (sent || !dialogRef.current || dialogRef.current.open) return
    setClosing(false)
    setError('')
    dialogRef.current.showModal()
  }

  function requestClose(force = false) {
    if (!force && submittingRef.current) return
    const dialog = dialogRef.current
    if (!dialog?.open) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setClosing(false)
      dialog.close()
      return
    }
    setClosing(true)
  }

  function handleDialogPointerDown(event: PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current
    if (!dialog || event.target !== dialog) {
      pointerDownOutsideRef.current = false
      return
    }
    pointerDownOutsideRef.current = isOutsideRect(
      event.clientX,
      event.clientY,
      dialog.getBoundingClientRect(),
    )
  }

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current
    const startedOutside = pointerDownOutsideRef.current
    pointerDownOutsideRef.current = false
    if (!dialog || !startedOutside || event.target !== dialog) return
    if (isOutsideRect(event.clientX, event.clientY, dialog.getBoundingClientRect())) {
      requestClose()
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || sent) return
    submittingRef.current = true
    setSubmitting(true)
    setError('')

    try {
      await api.reportEvaluation({
        exercise_id: evaluation.exercise_id,
        exercise_prompt: exercisePrompt,
        recognized_translation: evaluation.recognized_translation,
        is_valid_response: evaluation.is_valid_response,
        accuracy_score: evaluation.accuracy_score,
        grammar_score: evaluation.grammar_score,
        naturalness_score: evaluation.naturalness_score,
        fluency_score: evaluation.fluency_score,
        overall_score: evaluation.overall_score,
        feedback: evaluation.feedback,
        message: message.trim(),
      }, accessToken)
      if (!mountedRef.current) return
      setSent(true)
      requestClose(true)
    } catch (requestError) {
      if (mountedRef.current) {
        setError(requestError instanceof Error ? requestError.message : 'Could not submit your report. Please try again.')
      }
    } finally {
      submittingRef.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  return (
    <div className="evaluation-report-action">
      <button
        className={`evaluation-report-button${sent ? ' is-sent' : ''}`}
        type="button"
        disabled={sent}
        onClick={openDialog}
        aria-haspopup="dialog"
      >
        <span className="evaluation-report-icon" aria-hidden="true">
          {sent ? (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.5 2.5v11" />
              <path d="M3.5 3.2h7.6l-1.4 2.6 1.4 2.7H3.5" />
            </svg>
          )}
        </span>
        <span aria-live="polite">{sent ? 'Report submitted' : 'Report evaluation'}</span>
      </button>
      <dialog
        ref={dialogRef}
        className={`modal-card evaluation-report-dialog${closing ? ' is-closing' : ''}`}
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        onPointerDown={handleDialogPointerDown}
        onClick={handleDialogClick}
        onCancel={(event) => {
          event.preventDefault()
          requestClose()
        }}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && closing) {
            setClosing(false)
            if (dialogRef.current?.open) dialogRef.current.close()
          }
        }}
      >
        <form onSubmit={handleSubmit} aria-busy={submitting}>
          <div className="modal-header"><p className="eyebrow">Exercise #{evaluation.exercise_id}</p></div>
          <h2 id={headingId}>Report this evaluation</h2>
          <div className="modal-body">
            <p id={descriptionId}>The exercise prompt, detected speech, scores, and feedback will be included automatically.</p>
          </div>
          <label htmlFor={messageId}>Your message <span>(optional)</span></label>
          <textarea
            id={messageId}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="What should we take a closer look at?"
            maxLength={messageLimit}
            rows={4}
            disabled={submitting}
            aria-describedby={hintId}
          />
          <p className="form-hint evaluation-report-count" id={hintId}>{message.length.toLocaleString()} / {messageLimit.toLocaleString()} characters</p>
          {error && <p className="status-message error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button className="button secondary" type="button" disabled={submitting} onClick={() => requestClose()}>Cancel</button>
            <button className="button" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit report'}</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
