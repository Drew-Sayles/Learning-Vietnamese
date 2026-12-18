import { useMemo, useState } from 'react'
import {
  TEST_ACHIEVEMENTS,
  filterTests,
  formatTestDuration,
  formatTestFilters,
  formatTestWhen,
  missedWords,
  sortTests,
  summarizeTests,
} from '../lib/testHistory'
import type { AchievementId, TestKind, TestRecord, TestSort, TestedWord } from '../types'
import { HeaderBar } from './HeaderBar'

interface TestHistoryScreenProps {
  tests: TestRecord[]
  onBack: () => void
  onRetest: (words: TestedWord[], missedOnly: boolean) => void
}

const SORTS: Array<{ value: TestSort; label: string }> = [
  { value: 'date-desc', label: 'Date · Newest' },
  { value: 'date-asc', label: 'Date · Oldest' },
  { value: 'score-desc', label: 'Score · Highest' },
  { value: 'score-asc', label: 'Score · Lowest' },
  { value: 'words-desc', label: 'Word count · Most' },
  { value: 'words-asc', label: 'Word count · Fewest' },
  { value: 'duration-asc', label: 'Duration · Shortest' },
  { value: 'duration-desc', label: 'Duration · Longest' },
]

const KINDS: Array<{ value: TestKind | 'all'; label: string }> = [
  { value: 'all', label: 'All modes' },
  { value: 'quiz', label: 'Standard quizzes' },
  { value: 'benchmark', label: '100-word benchmark' },
  { value: 'sprint', label: 'Timed sprint' },
  { value: 'retest', label: 'Retests' },
  { value: 'pronunciation', label: 'Pronunciation' },
]

function resultLabel(result: TestedWord['result']): string {
  if (result === 'correct') return 'Correct'
  if (result === 'almost') return 'Almost'
  return 'Missed'
}

function responseText(record: TestRecord, word: TestedWord): string {
  if (!word.response) return word.result === 'correct' ? '' : 'No answer'
  if (record.filters.mode === 'pronunciation') return `Heard: ${word.response}`
  if (record.filters.mode === 'type-answer') return `Typed: ${word.response}`
  return `Chose: ${word.response}`
}

export function TestHistoryScreen({ tests, onBack, onRetest }: TestHistoryScreenProps) {
  const [sort, setSort] = useState<TestSort>('date-desc')
  const [kind, setKind] = useState<TestKind | 'all'>('all')
  const [achievement, setAchievement] = useState<AchievementId | 'all'>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [missedOnly, setMissedOnly] = useState(false)
  const summary = useMemo(() => summarizeTests(tests), [tests])
  const visible = useMemo(
    () => sortTests(filterTests(tests, { kind, achievement }), sort),
    [tests, kind, achievement, sort],
  )

  return (
    <div className="screen">
      <HeaderBar title="Test history" subtitle="Newest first. Sort, filter, and revisit every word." onBack={onBack} />

      <section className="stat-grid" aria-label="Test history summary">
        <div><strong>{summary.totalTests}</strong><span>Tests</span></div>
        <div><strong>{summary.averageAccuracy == null ? '—' : `${Math.round(summary.averageAccuracy * 100)}%`}</strong><span>Avg accuracy</span></div>
        <div><strong>{formatTestDuration(summary.totalDurationMs)}</strong><span>Study time</span></div>
        <div><strong>{summary.totalAchievements}</strong><span>Achievements</span></div>
      </section>

      <section className="panel">
        <label className="stack-label">
          Sort
          <select value={sort} onChange={(event) => setSort(event.target.value as TestSort)}>
            {SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <div className="filter-grid">
          <label className="stack-label">
            Mode
            <select value={kind} onChange={(event) => setKind(event.target.value as TestKind | 'all')}>
              {KINDS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="stack-label">
            Achievement
            <select value={achievement} onChange={(event) => setAchievement(event.target.value as AchievementId | 'all')}>
              <option value="all">All achievements</option>
              {TEST_ACHIEVEMENTS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
        </div>
      </section>

      {tests.length === 0 ? (
        <section className="panel">
          <h3>No tests yet</h3>
          <p className="muted">Finish a quiz, sprint, benchmark, or retest and it will stay here, including the words from that sitting.</p>
        </section>
      ) : visible.length === 0 ? (
        <section className="panel">
          <h3>Nothing matches</h3>
          <p className="muted">Try another mode or achievement filter.</p>
        </section>
      ) : (
        <section className="panel">
          <ul className="test-list">
            {visible.map((record) => {
              const open = openId === record.id
              const missed = missedWords(record.words)
              const shown = missedOnly ? missed : record.words
              return (
                <li key={record.id} className="test-card">
                  <div className="test-card-top">
                    <div>
                      <p className="eyebrow">{record.label}</p>
                      <h3>{formatTestWhen(record.endedAt)}</h3>
                    </div>
                    <strong className="test-score">{record.score}%</strong>
                  </div>
                  <p className="test-meta">
                    {record.wordCount} {record.wordCount === 1 ? 'word' : 'words'}
                    {' · '}
                    {formatTestDuration(record.durationMs)}
                    {' · '}
                    {record.correct} correct
                    {' · '}
                    {record.incorrect} missed
                    {record.almost > 0 ? ` · ${record.almost} almost` : ''}
                    {record.kind === 'sprint' && record.wpm != null ? ` · ${record.wpm.toFixed(1)} wpm` : ''}
                  </p>
                  <p className="muted">{formatTestFilters(record)}</p>
                  {record.achievements.length > 0 ? (
                    <div className="achievement-row">
                      {record.achievements.map((badge) => (
                        <span key={badge.id} className="achievement-badge" data-id={badge.id}>{badge.label}</span>
                      ))}
                    </div>
                  ) : null}
                  <div className="action-row">
                    <button
                      type="button"
                      className="secondary-btn"
                      aria-expanded={open}
                      onClick={() => {
                        setOpenId(open ? null : record.id)
                        setMissedOnly(false)
                      }}
                    >
                      {open ? 'Hide words' : 'View words'}
                    </button>
                  </div>
                  {open ? (
                    <div className="test-detail">
                      {record.words.length === 0 ? (
                        <p className="muted">Word-by-word answers were not saved for this earlier test.</p>
                      ) : (
                        <>
                          <div className="chip-row">
                            <button type="button" className={`chip-btn ${missedOnly ? '' : 'active'}`} onClick={() => setMissedOnly(false)}>
                              All words
                            </button>
                            <button type="button" className={`chip-btn ${missedOnly ? 'active' : ''}`} onClick={() => setMissedOnly(true)}>
                              Missed only
                            </button>
                          </div>
                          {shown.length === 0 ? <p className="muted">Every word in this test was correct.</p> : (
                            <ul className="test-words">
                              {shown.map((word, index) => {
                                const response = responseText(record, word)
                                return (
                                  <li key={`${word.id}-${index}`} className={word.result === 'correct' ? 'correct' : 'missed'}>
                                    <span className="vi">{word.vietnamese}</span>
                                    <span>{word.english}</span>
                                    <span className="muted">{resultLabel(word.result)}{response ? ` · ${response}` : ''}</span>
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        </>
                      )}
                      <div className="action-row">
                        <button type="button" className="primary-btn" disabled={record.words.length === 0} onClick={() => onRetest(record.words, false)}>
                          Retest these words
                        </button>
                        <button type="button" className="secondary-btn" disabled={missed.length === 0} onClick={() => onRetest(missed, true)}>
                          Retest missed
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
