import { useEffect, useRef, useState } from 'react'
import {
  mediaRecordingSupported,
  pronunciationResultKind,
  scorePronunciation,
  speechRecognitionSupported,
  startPronunciationCapture,
  transcribeWithWhisper,
  whisperAvailable,
  type CaptureSession,
} from '../lib/pronunciation'
import { speakVietnamese } from '../lib/speech'
import type { PronunciationScore, QuizSettings, ResultKind } from '../types'

interface PronunciationPanelProps {
  target: string
  settings: QuizSettings
  speechAvailable: boolean
  required: boolean
  onGraded?: (result: ResultKind, score: PronunciationScore) => void
}

export function PronunciationPanel({
  target,
  settings,
  speechAvailable,
  required,
  onGraded,
}: PronunciationPanelProps) {
  const [recording, setRecording] = useState(false)
  const [interim, setInterim] = useState('')
  const [score, setScore] = useState<PronunciationScore | null>(null)
  const [error, setError] = useState('')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)
  const sessionRef = useRef<CaptureSession | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const recognitionOk = speechRecognitionSupported()
  const recorderOk = mediaRecordingSupported()

  useEffect(() => {
    setRecording(false)
    setInterim('')
    setScore(null)
    setError('')
    setAudioUrl((current) => {
      if (current) URL.revokeObjectURL(current)
      return null
    })
    sessionRef.current = null
  }, [target])

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
  }, [audioUrl])

  async function start() {
    setError('')
    setScore(null)
    setInterim('')
    try {
      sessionRef.current = await startPronunciationCapture(setInterim)
      setRecording(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Microphone access was blocked.')
    }
  }

  async function stop() {
    const session = sessionRef.current
    if (!session) return
    setRecording(false)
    const result = await session.stop()
    sessionRef.current = null
    if (result.blob) {
      setAudioUrl((current) => {
        if (current) URL.revokeObjectURL(current)
        return URL.createObjectURL(result.blob as Blob)
      })
    }

    let heard = result.heard
    let alternatives = result.alternatives
    if (!heard && result.blob && whisperAvailable(settings)) {
      try {
        heard = await transcribeWithWhisper(settings, result.blob)
        alternatives = heard ? [heard] : []
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Whisper transcription failed.')
      }
    }

    if (!heard) {
      setError(
        recognitionOk
          ? `Could not recognize Vietnamese speech${result.recognitionError ? ` (${result.recognitionError})` : ''}. You can still compare your recording with the reference audio.`
          : 'This browser cannot recognize vi-VN speech. Record, play back, and compare with the reference audio.',
      )
      if (required) onGraded?.('almost', scorePronunciation(target, '', []))
      return
    }

    const next = scorePronunciation(target, heard, alternatives)
    setScore(next)
    if (required) onGraded?.(pronunciationResultKind(next.score), next)
  }

  return (
    <section className={`pronounce-panel ${required ? 'required' : ''}`}>
      <div className="context-toolbar">
        <div>
          <p className="eyebrow">Pronunciation</p>
          <h2>{required ? 'Say the Vietnamese phrase' : 'Speak / test pronunciation'}</h2>
        </div>
      </div>
      <p className="target-vi">{target}</p>
      <div className="action-row">
        {speechAvailable ? (
          <>
            <button type="button" className="secondary-btn" onClick={() => speakVietnamese(target, slow ? 0.7 : 0.92)}>
              Hear reference
            </button>
            <button type="button" className={`chip-btn ${slow ? 'active' : ''}`} onClick={() => setSlow((value) => !value)}>
              {slow ? 'Slow 0.7x' : 'Normal speed'}
            </button>
          </>
        ) : (
          <p className="muted">Reference speech is unavailable in this browser.</p>
        )}
        {recorderOk ? (
          <button type="button" className="primary-btn" onClick={() => void (recording ? stop() : start())}>
            {recording ? 'Stop recording' : 'Speak / Test Pronunciation'}
          </button>
        ) : (
          <p className="muted">Microphone recording is not supported here.</p>
        )}
        {audioUrl ? (
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              if (!audioRef.current) audioRef.current = new Audio(audioUrl)
              audioRef.current.src = audioUrl
              void audioRef.current.play()
            }}
          >
            Play my recording
          </button>
        ) : null}
      </div>
      {recording ? <p className="muted">Listening… {interim || 'say the phrase clearly'}</p> : null}
      {score ? (
        <div className="score-card">
          <p><strong>Score: {score.score}</strong> · {score.exactCount} exact · {score.toneCount} tone mismatch · {score.missedCount} missed</p>
          <p><strong>What I heard:</strong> {score.heardText || '—'}</p>
          {score.alternatives.length > 1 ? (
            <p className="muted">Also considered: {score.alternatives.slice(1).join(' · ')}</p>
          ) : null}
          <div className="word-scores">
            {score.words.filter((word) => word.match !== 'extra').map((word) => (
              <span key={`${word.target}-${word.heard}-${word.match}`} className={`word-pill ${word.match}`}>
                {word.target}
                {word.match === 'tone' ? ` → ${word.heard} (right base word, wrong tone)` : ''}
                {word.match === 'missed' ? ' · missed' : ''}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {error ? <p className="error-text">{error}</p> : null}
    </section>
  )
}
