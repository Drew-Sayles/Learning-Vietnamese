import { useEffect, useMemo, useState } from 'react'
import { firstLettersHint, wordCount } from '../lib/text'
import { gradeAnswer } from '../lib/grading'
import { speakVietnamese, stopSpeaking } from '../lib/speech'
import { formatClock } from '../lib/sprint'
import type {
  ContextIndex,
  PhraseStats,
  QuizQuestion,
  PronunciationScore,
  QuizSettings,
  ResultKind,
} from '../types'
import { ContextPanel } from './ContextPanel'
import { HeaderBar } from './HeaderBar'
import { PronunciationPanel } from './PronunciationPanel'

interface QuizScreenProps {
  questions: QuizQuestion[]
  settings: QuizSettings
  index: number
  stats: PhraseStats
  contextIndex: ContextIndex
  speechAvailable: boolean
  sessionStreak: number
  onBookmark: () => void
  onGrade: (result: ResultKind, response?: string) => void
  onOverrideCorrect: () => void
  onNext: () => void
  onExit: () => void
  onSettings: () => void
  sprintEndsAt?: number | null
  onSprintExpire?: () => void
  onPronunciationDetail?: (score: PronunciationScore) => void
}

export function QuizScreen({
  questions,
  settings,
  index,
  stats,
  contextIndex,
  speechAvailable,
  sessionStreak,
  onBookmark,
  onGrade,
  onOverrideCorrect,
  onNext,
  onExit,
  onSettings,
  sprintEndsAt = null,
  onSprintExpire,
  onPronunciationDetail,
}: QuizScreenProps) {
  const question = questions[index]
  const [typed, setTyped] = useState('')
  const [hint, setHint] = useState(false)
  const [feedback, setFeedback] = useState<ResultKind | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number>(settings.timer)
  const [showChoices, setShowChoices] = useState(false)
  const [sprintLeft, setSprintLeft] = useState(0)
  const answered = feedback !== null
  const pronunciationMode = settings.mode === 'pronunciation'

  useEffect(() => {
    if (!answered) return
    document.getElementById('quiz-feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [answered])

  useEffect(() => {
    setTyped('')
    setHint(false)
    setFeedback(null)
    setSelected(null)
    setShowChoices(false)
    setSecondsLeft(settings.timer)
    stopSpeaking()
    if (settings.autoPlayAudio && settings.audioEnabled && speechAvailable) {
      speakVietnamese(question.phrase.vietnamese)
    }
  }, [question.phrase.id, settings.autoPlayAudio, settings.audioEnabled, settings.timer, speechAvailable, question.phrase.vietnamese])

  useEffect(() => {
    if (!sprintEndsAt || !onSprintExpire) return
    let fired = false
    const tick = () => {
      const left = sprintEndsAt - Date.now()
      setSprintLeft(left)
      if (left <= 0 && !fired) {
        fired = true
        onSprintExpire()
      }
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [sprintEndsAt, onSprintExpire])

  useEffect(() => {
    if (!settings.timer || answered || sprintEndsAt) return
    const timer = window.setInterval(() => {
      setSecondsLeft((value) => {
        if (value <= 1) {
          window.clearInterval(timer)
          queueMicrotask(() => finish('incorrect'))
          return 0
        }
        return value - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [settings.timer, answered, question.phrase.id, onGrade])

  const hintText = useMemo(() => {
    const answer = pronunciationMode ? question.phrase.vietnamese : question.answer
    return `${wordCount(answer)} words · ${firstLettersHint(answer)}`
  }, [pronunciationMode, question.answer, question.phrase.vietnamese])

  function finish(result: ResultKind, response = '') {
    if (answered) return
    setFeedback(result)
    onGrade(result, response)
  }

  function submitTyped() {
    if (answered) {
      onNext()
      return
    }
    const grade = gradeAnswer(typed, question.answer)
    finish(grade.correct ? 'correct' : 'incorrect', typed)
  }

  function choose(choice: string) {
    if (answered) return
    setSelected(choice)
    finish(choice === question.answer ? 'correct' : 'incorrect', choice)
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      if (event.key === 'Enter') {
        event.preventDefault()
        if (answered) onNext()
        else if (settings.mode === 'type-answer') submitTyped()
        return
      }
      if (typing) return
      if (settings.mode === 'multiple-choice' && ['1', '2', '3', '4'].includes(event.key)) {
        const choice = question.choices[Number(event.key) - 1]
        if (choice) choose(choice)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const progressLabel = settings.sessionLength === 'endless'
    ? `${index + 1} / ${questions.length}`
    : `${index + 1} / ${questions.length}`

  return (
    <div className="screen quiz-screen">
      <HeaderBar
        title={progressLabel}
        subtitle={`Streak ${sessionStreak}`}
        onBack={onExit}
        backLabel="End session"
        onSettings={onSettings}
      />

      <div className="progress-track" aria-hidden="true">
        <span style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>
      {sprintEndsAt ? <p className="timer-pill sprint-clock">{formatClock(sprintLeft)}</p> : null}
      {settings.timer && !sprintEndsAt ? <p className="timer-pill">{secondsLeft}s</p> : null}

      <section className="prompt-card">
        <div className="prompt-meta">
          <span>#{question.phrase.id}</span>
          <span>{question.direction === 'vi-en' ? 'Vietnamese → English' : 'English → Vietnamese'}</span>
          <button type="button" className="text-btn" onClick={onBookmark}>
            {stats.bookmarked ? '★ Starred' : '☆ Star'}
          </button>
        </div>
        <p className={`prompt-text ${question.direction === 'vi-en' || pronunciationMode ? 'vi' : ''}`}>
          {pronunciationMode ? question.phrase.vietnamese : question.prompt}
        </p>
        {pronunciationMode ? <p className="muted">{question.phrase.english}</p> : null}
        <div className="action-row">
          {speechAvailable && settings.audioEnabled ? (
            <button type="button" className="secondary-btn" onClick={() => speakVietnamese(question.phrase.vietnamese)}>
              Play Vietnamese
            </button>
          ) : null}
          {settings.hintsEnabled ? (
            <button type="button" className="secondary-btn" onClick={() => setHint(true)}>Hint</button>
          ) : null}
        </div>
        {hint ? <p className="hint-text">{hintText}</p> : null}
      </section>

      {settings.mode === 'multiple-choice' ? (
        <div className="choice-list">
          {question.choices.map((choice, choiceIndex) => {
            const state = !answered
              ? ''
              : choice === question.answer
                ? 'correct'
                : choice === selected
                  ? 'wrong'
                  : ''
            return (
              <button
                key={choice}
                type="button"
                className={`answer-btn ${state}`}
                onClick={() => choose(choice)}
              >
                <span>{choiceIndex + 1}</span>
                {choice}
              </button>
            )
          })}
        </div>
      ) : null}

      {settings.mode === 'type-answer' ? (
        <form
          className="type-form"
          onSubmit={(event) => {
            event.preventDefault()
            submitTyped()
          }}
        >
          <input
            autoFocus
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={question.direction === 'vi-en' ? 'Type the English translation' : 'Gõ bản dịch tiếng Việt'}
            disabled={answered}
          />
          <button type="submit" className="primary-btn">{answered ? 'Next' : 'Check'}</button>
          {!answered && !showChoices ? (
            <button type="button" className="secondary-btn" onClick={() => setShowChoices(true)}>
              Don't know? Show 3 choices
            </button>
          ) : null}
        </form>
      ) : null}

      {settings.mode === 'type-answer' && showChoices && !answered ? (
        <div className="choice-list">
          {question.choices.map((choice) => (
            <button key={choice} type="button" className="answer-btn" onClick={() => choose(choice)}>
              {choice}
            </button>
          ))}
        </div>
      ) : null}

      {answered ? (
        <section id="quiz-feedback" className={`feedback-card ${feedback}`}>
          <p>
            {feedback === 'correct' ? 'Correct' : feedback === 'almost' ? 'Almost' : 'Not quite'}
            {!pronunciationMode ? ` · ${question.answer}` : ` · ${question.phrase.vietnamese}`}
          </p>
          {settings.mode === 'type-answer' && feedback === 'incorrect' ? (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setFeedback('correct')
                onOverrideCorrect()
              }}
            >
              Count as correct
            </button>
          ) : null}
          <button type="button" className="primary-btn" onClick={onNext}>
            {index + 1 >= questions.length ? 'See summary' : 'Next'}
          </button>
        </section>
      ) : null}

      <PronunciationPanel
        target={question.phrase.vietnamese}
        settings={settings}
        speechAvailable={speechAvailable}
        required={pronunciationMode}
        onGraded={pronunciationMode ? (result, score) => {
          onPronunciationDetail?.(score)
          finish(result, score.heardText)
        } : undefined}
      />

      <ContextPanel
        phrase={question.phrase}
        mode={settings.contextMode}
        index={contextIndex}
        settings={settings}
        answered={answered}
        speechAvailable={speechAvailable}
      />

      <p className="keyboard-hint">Desktop: 1–4 choose, Enter submits or advances.</p>
    </div>
  )
}
