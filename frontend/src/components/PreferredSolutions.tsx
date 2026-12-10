import { useEffect, useId, useRef, useState } from 'react'
import type { CefrLevel } from '../types/api'

const levels: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

function voicesForLanguage(voices: SpeechSynthesisVoice[], language: string) {
  const locale = language.toLowerCase()
  const baseLanguage = locale.split('-')[0]
  return voices
    .filter((voice) => voice.lang.toLowerCase().split('-')[0] === baseLanguage)
    .sort((first, second) => Number(second.lang.toLowerCase() === locale) - Number(first.lang.toLowerCase() === locale))
}

export function PreferredSolutions({ solutions, solutionLevels, language }: {
  solutions: string[]
  solutionLevels?: Record<string, CefrLevel> | null
  language: string
}) {
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const [playbackMessage, setPlaybackMessage] = useState('')
  const [playbackRate, setPlaybackRate] = useState(1)
  const [voices, setVoices] = useState(() => window.speechSynthesis?.getVoices() ?? [])
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('')
  const playbackSpeedLabelId = useId()

  useEffect(() => {
    const synthesis = window.speechSynthesis
    if (!synthesis) return
    const updateVoices = () => setVoices(synthesis.getVoices())
    synthesis.addEventListener('voiceschanged', updateVoices)
    synthesis.getVoices()
    return () => {
      synthesis.removeEventListener('voiceschanged', updateVoices)
      if (utteranceRef.current) {
        utteranceRef.current = null
        synthesis.cancel()
      }
    }
  }, [language])

  function playSolution(solution: string) {
    setPlaybackMessage('')
    const synthesis = window.speechSynthesis
    if (!synthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
      setPlaybackMessage('Speech playback is unavailable in this browser.')
      return
    }

    const availableVoices = synthesis.getVoices()
    setVoices(availableVoices)
    const matchingVoices = voicesForLanguage(availableVoices, language)
    const voice = matchingVoices.find((item) => item.voiceURI === selectedVoiceUri) ?? matchingVoices[0]
    if (!voice) {
      setPlaybackMessage('This device has no speech voice available for this language.')
      return
    }

    if (utteranceRef.current) {
      utteranceRef.current = null
      synthesis.cancel()
    }

    const utterance = new SpeechSynthesisUtterance(solution)
    utterance.lang = voice.lang
    utterance.voice = voice
    utterance.rate = playbackRate
    utterance.onend = () => {
      if (utteranceRef.current === utterance) utteranceRef.current = null
    }
    utterance.onerror = () => {
      if (utteranceRef.current !== utterance) return
      utteranceRef.current = null
      setPlaybackMessage('Could not play this solution. Please try again.')
    }
    utteranceRef.current = utterance
    synthesis.speak(utterance)
  }

  function renderSolution(solution: string) {
    return (
      <li className="preferred-solution-row" key={solution}>
        <button className="preferred-solution-play" type="button" lang="en" aria-label="Play this solution" onClick={() => playSolution(solution)}>
          <span aria-hidden="true" />
        </button>
        <span>{solution}</span>
      </li>
    )
  }

  if (solutions.length === 0) return <p>No preferred solutions have been added for this exercise.</p>

  const distinctSolutions = [...new Set(solutions)]
  const unlabelled = distinctSolutions.filter((solution) => !solutionLevels || !Object.hasOwn(solutionLevels, solution))
  const matchingVoices = voicesForLanguage(voices, language)
  const selectedVoice = matchingVoices.find((voice) => voice.voiceURI === selectedVoiceUri) ?? matchingVoices[0]

  return (
    <div className="preferred-solution-groups" lang={language}>
      <div className="preferred-solution-playback-controls" lang="en">
        <div className="preferred-solution-playback-field">
          <span id={playbackSpeedLabelId}>Playback speed</span>
          <div className="preferred-solution-speed" role="group" aria-labelledby={playbackSpeedLabelId}>
            <button type="button" aria-pressed={playbackRate === 1} onClick={() => setPlaybackRate(1)}>
              Normal
            </button>
            <button type="button" aria-pressed={playbackRate === 0.75} onClick={() => setPlaybackRate(0.75)}>
              Slow
            </button>
          </div>
        </div>
        {matchingVoices.length > 1 && (
          <label className="preferred-solution-playback-field preferred-solution-voice">
            Voice
            <select value={selectedVoice?.voiceURI ?? ''} onChange={(event) => setSelectedVoiceUri(event.target.value)}>
              {matchingVoices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {levels.map((level) => {
        const translations = distinctSolutions.filter((solution) => solutionLevels?.[solution] === level)
        if (translations.length === 0) return null
        return (
          <div className={`preferred-solution-group level-${level.toLowerCase()}`} key={level}>
            <span className="level-badge">{level}</span>
            <ul role="list">{translations.map(renderSolution)}</ul>
          </div>
        )
      })}
      {unlabelled.length > 0 && (
        <div className="preferred-solution-group">
          <ul role="list">{unlabelled.map(renderSolution)}</ul>
        </div>
      )}
      <div className="preferred-solution-playback-status" lang="en" role="status">{playbackMessage}</div>
    </div>
  )
}
