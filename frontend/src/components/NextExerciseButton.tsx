import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { readExerciseFilters } from '../lib/practice'

interface NextExerciseButtonProps {
  sourceCode: string
  targetCode: string
  exerciseId: number
}

export function NextExerciseButton({ sourceCode, targetCode, exerciseId }: NextExerciseButtonProps) {
  const { accessToken } = useAuth()
  const { search } = useLocation()
  const navigate = useNavigate()
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  async function openNextExercise() {
    if (status === 'loading' || status === 'empty') return
    setStatus('loading')
    const { level, topics, completed } = readExerciseFilters(new URLSearchParams(search))
    try {
      const nextId = await api.getNextExercise(
        sourceCode, targetCode, exerciseId, accessToken, level, topics, true, completed,
      )
      if (!mounted.current) return
      if (nextId === null) {
        setStatus('empty')
        return
      }
      navigate(`/practice/${sourceCode}/${targetCode}/exercises/${nextId}/study${search}`)
    } catch {
      if (mounted.current) setStatus('error')
    }
  }

  return (
    <div className="next-exercise-action">
      <button
        className="button secondary"
        type="button"
        onClick={() => void openNextExercise()}
        disabled={status === 'loading' || status === 'empty'}
      >
        {status === 'loading' ? 'Finding next exercise…' : status === 'empty' ? 'No more exercises' : 'Next exercise →'}
      </button>
      {status === 'empty' && <p className="form-hint" role="status">You’ve reached the last available exercise matching your filters.</p>}
      {status === 'error' && <p className="form-hint" role="alert">Could not load the next exercise. Please try again.</p>}
    </div>
  )
}
