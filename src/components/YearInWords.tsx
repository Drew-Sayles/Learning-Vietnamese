import { useMemo, useState } from 'react'
import { formatDuration, yearInsights } from '../lib/history'
import type { Phrase, PhraseStats, StudySession } from '../types'
import { HeaderBar } from './HeaderBar'

interface YearInWordsProps {
  history: StudySession[]
  phrases: Phrase[]
  stats: Record<string, PhraseStats>
  reviewsByDay: Record<string, number>
  onBack: () => void
}

export function YearInWords({ history, phrases, stats, reviewsByDay, onBack }: YearInWordsProps) {
  const [currentYear] = useState(() => new Date().getFullYear())
  const years = useMemo(() => {
    const found = new Set<number>([currentYear])
    for (const session of history) found.add(new Date(session.endedAt).getFullYear())
    return [...found].sort((a, b) => b - a)
  }, [currentYear, history])
  const [year, setYear] = useState<number | 'all'>(currentYear)
  const insights = useMemo(
    () => yearInsights(history, phrases, stats, reviewsByDay, year),
    [history, phrases, stats, reviewsByDay, year],
  )
  const peak = Math.max(1, ...insights.months.flatMap((month) => [month.reviewed, month.added]))

  return (
    <div className="screen">
      <HeaderBar title="Year in Words" subtitle="A look back at the vocabulary you kept." onBack={onBack} />
      <div className="chip-row">
        <button type="button" className={`chip-btn ${year === 'all' ? 'active' : ''}`} onClick={() => setYear('all')}>All time</button>
        {years.map((item) => (
          <button key={item} type="button" className={`chip-btn ${year === item ? 'active' : ''}`} onClick={() => setYear(item)}>
            {item}
          </button>
        ))}
      </div>
      <section className="stat-grid">
        <div><strong>{insights.reviewed}</strong><span>Reviewed</span></div>
        <div><strong>{insights.uniquePracticed}</strong><span>Unique words</span></div>
        <div><strong>{insights.mastered}</strong><span>Mastered</span></div>
        <div><strong>{insights.added}</strong><span>New words</span></div>
        <div><strong>{formatDuration(insights.practiceMs)}</strong><span>Practice time</span></div>
        <div><strong>{insights.longestStreak}</strong><span>Longest streak</span></div>
        <div><strong>{insights.bestBenchmark ? `${Math.round(insights.bestBenchmark.accuracy * 100)}%` : '—'}</strong><span>Best benchmark</span></div>
        <div><strong>{insights.bestSprintWpm != null ? insights.bestSprintWpm.toFixed(1) : '—'}</strong><span>Best sprint WPM</span></div>
      </section>
      <section className="panel">
        <h3>Month by month</h3>
        <div className="month-chart" aria-label="Words reviewed and added by month">
          {insights.months.map((month) => (
            <div key={month.label} className="month-col">
              <div className="month-bars">
                <span className="bar reviewed" style={{ height: `${(month.reviewed / peak) * 100}%` }} title={`${month.reviewed} reviewed`} />
                <span className="bar added" style={{ height: `${(month.added / peak) * 100}%` }} title={`${month.added} added`} />
              </div>
              <em>{month.label}</em>
            </div>
          ))}
        </div>
        <p className="muted">Green is words reviewed. Gold is new words added.</p>
      </section>
      <section className="panel">
        <h3>Topics and grammar mastered</h3>
        {insights.topics.length === 0 && insights.grammar.length === 0 ? <p className="muted">Mastered words will gather here through the year.</p> : null}
        <div className="chip-row">
          {insights.topics.map((topic) => <span key={topic.label} className="source-pill">{topic.label} · {topic.count}</span>)}
          {insights.grammar.map((item) => <span key={item.label} className="source-pill">{item.label} · {item.count}</span>)}
        </div>
      </section>
      <section className="panel">
        <h3>Pronunciation tones</h3>
        <ul className="history-list">
          {insights.tones.map((tone) => (
            <li key={tone.tone}>
              <strong>{tone.label}</strong>
              <span>{tone.accuracy == null ? 'No attempts yet' : `${Math.round(tone.accuracy * 100)}% exact`}</span>
              <span className="muted">{tone.total} syllables</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h3>Conquered words</h3>
        {insights.conquered.length === 0 ? <p className="muted">Missed words that you later master show up here.</p> : (
          <ul className="missed-list">
            {insights.conquered.map((phrase) => (
              <li key={phrase.id}><span className="vi">{phrase.vietnamese}</span><span>{phrase.english}</span></li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel">
        <h3>Most practiced</h3>
        {insights.practiced.length === 0 ? <p className="muted">Practice a session and these words will fill in.</p> : (
          <ul className="history-list">
            {insights.practiced.map((item) => (
              <li key={item.phrase.id}>
                <strong className="vi">{item.phrase.vietnamese}</strong>
                <span>{item.phrase.english}</span>
                <span className="muted">{item.count === 1 ? '1 time' : `${item.count} times`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
