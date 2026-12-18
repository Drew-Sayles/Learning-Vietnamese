import { formatTestDuration } from '../lib/testHistory'
import type { Phrase, SessionSummary, SprintRun, TestRecord } from '../types'
import { HeaderBar } from './HeaderBar'

interface SummaryScreenProps {
  summary: SessionSummary
  missedPhrases: Phrase[]
  onReviewMissed: () => void
  onHome: () => void
  sprint?: SprintRun | null
  testRecord?: TestRecord | null
}

export function SummaryScreen({ summary, missedPhrases, onReviewMissed, onHome, sprint, testRecord = null }: SummaryScreenProps) {
  const accuracy = summary.total === 0 ? 0 : summary.correct / summary.total
  return (
    <div className="screen">
      <HeaderBar title="Session complete" subtitle="Nice work — review anything that slipped." onBack={onHome} />
      {sprint ? (
        <section className="hero-card">
          <p className="eyebrow">Sprint summary · {sprint.durationMinutes} min</p>
          <h2>{sprint.personalBest ? 'New personal best' : 'Sprint complete'}</h2>
          <div className="stat-grid">
            <div><strong>{sprint.attempted}</strong><span>Attempted</span></div>
            <div><strong>{sprint.correct}</strong><span>Understood</span></div>
            <div><strong>{Math.round(sprint.accuracy * 100)}%</strong><span>Accuracy</span></div>
            <div><strong>{sprint.wpm.toFixed(1)}</strong><span>Words / min</span></div>
          </div>
          <p className="muted">
            {sprint.personalBest
              ? `Best ${sprint.durationMinutes}-minute sprint so far.`
              : `Not a personal best for ${sprint.durationMinutes} minutes yet.`}
          </p>
        </section>
      ) : null}
      <section className="hero-card">
        <p className="eyebrow">Accuracy</p>
        <h2>{Math.round(accuracy * 100)}%</h2>
        {testRecord ? (
          <p className="muted">
            {testRecord.label} · {testRecord.wordCount} {testRecord.wordCount === 1 ? 'word' : 'words'} · {formatTestDuration(testRecord.durationMs)}
          </p>
        ) : null}
        <div className="stat-grid">
          <div><strong>{summary.correct}</strong><span>Correct</span></div>
          <div><strong>{summary.almost}</strong><span>Almost</span></div>
          <div><strong>{summary.incorrect}</strong><span>Missed</span></div>
          <div><strong>{summary.bestStreak}</strong><span>Best streak</span></div>
        </div>
      </section>

      {testRecord && testRecord.achievements.length > 0 ? (
        <section className="panel">
          <h3>Achievements</h3>
          <div className="achievement-row">
            {testRecord.achievements.map((badge) => (
              <span key={badge.id} className="achievement-badge" data-id={badge.id}>{badge.label}</span>
            ))}
          </div>
        </section>
      ) : null}

      {missedPhrases.length > 0 ? (
        <section className="panel">
          <h3>Missed phrases</h3>
          <ul className="missed-list">
            {missedPhrases.map((phrase) => (
              <li key={phrase.id}>
                <strong>#{phrase.id}</strong>
                <span className="vi">{phrase.vietnamese}</span>
                <span>{phrase.english}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="panel">
          <p>Every phrase in this session landed cleanly.</p>
        </section>
      )}

      <div className="sticky-cta">
        {missedPhrases.length > 0 ? (
          <button type="button" className="primary-btn" onClick={onReviewMissed}>
            Review missed phrases
          </button>
        ) : null}
        <button type="button" className="secondary-btn" onClick={onHome}>
          Back to setup
        </button>
      </div>
    </div>
  )
}
