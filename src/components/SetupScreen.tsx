import { LENGTH_LABELS } from '../lib/defaults'
import { dailyEncouragement } from '../lib/sprint'
import type { QuizSettings, SprintRun } from '../types'
import { HeaderBar } from './HeaderBar'

interface SetupScreenProps {
  settings: QuizSettings
  phraseCount: number
  datasetLabel: string
  lastSyncedLabel: string
  poolCount: number
  mastery: { seen: number; unseen: number; missed: number; starred: number; mastered: number }
  bestStreak: number
  recentAccuracy: number | null
  onChange: (settings: QuizSettings) => void
  onStart: () => void
  onQuickStart: (count: 10 | 25 | 50) => void
  onSettings: () => void
  onDataset: () => void
  reviewsToday: number
  reviewStreakCount: number
  sprints: SprintRun[]
  onStartSprint: (minutes: number, mode: 'multiple-choice' | 'type-answer') => void
  onYear: () => void
  onHistory: () => void
  onBenchmark: () => void
  benchmarkReady: boolean
}

function ChoiceGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="choice-group">
      <legend>{label}</legend>
      <div className="chip-row">
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className={`chip-btn ${option.value === value ? 'active' : ''}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function SetupScreen({
  settings,
  phraseCount,
  datasetLabel,
  lastSyncedLabel,
  poolCount,
  mastery,
  bestStreak,
  recentAccuracy,
  onChange,
  onStart,
  onQuickStart,
  onSettings,
  onDataset,
  reviewsToday,
  reviewStreakCount,
  sprints,
  onStartSprint,
  onYear,
  onHistory,
  onBenchmark,
  benchmarkReady,
}: SetupScreenProps) {
  const update = <K extends keyof QuizSettings>(key: K, value: QuizSettings[K]) => {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="screen">
      <HeaderBar title="Dịch" subtitle="Vietnamese translation practice" onSettings={onSettings} />

      <section className="hero-card">
        <p className="eyebrow">Saved phrases</p>
        <h2>{phraseCount.toLocaleString()} entries ready</h2>
        <p className="muted">{datasetLabel}</p>
        <p className="muted">Baseline / Last Synced: {lastSyncedLabel}</p>
        <div className="stat-grid">
          <div><strong>{mastery.unseen}</strong><span>Unseen</span></div>
          <div><strong>{mastery.missed}</strong><span>Needs review</span></div>
          <div><strong>{mastery.starred}</strong><span>Starred</span></div>
          <div><strong>{bestStreak}</strong><span>Best streak</span></div>
        </div>
        {recentAccuracy != null ? (
          <p className="muted">Last session accuracy: {Math.round(recentAccuracy * 100)}%</p>
        ) : null}
      </section>

      <section className="hero-card">
        <p className="eyebrow">Today's review</p>
        <h2>{reviewsToday} / {settings.dailyReviewTarget}</h2>
        <div className="progress-track" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (reviewsToday / Math.max(settings.dailyReviewTarget, 1)) * 100)}%` }} />
        </div>
        <p>{dailyEncouragement(reviewsToday, settings.dailyReviewTarget)}</p>
        <p className="muted">Daily review streak: {reviewStreakCount} day{reviewStreakCount === 1 ? '' : 's'}</p>
        <div className="chip-row">
          {[25, 50, 100].map((target) => (
            <button
              key={target}
              type="button"
              className={`chip-btn ${settings.dailyReviewTarget === target ? 'active' : ''}`}
              onClick={() => update('dailyReviewTarget', target)}
            >
              {target}/day
            </button>
          ))}
        </div>
        <label className="search-field">
          Custom daily target
          <input
            type="number"
            min={1}
            max={500}
            value={settings.dailyReviewTarget}
            onChange={(event) => update('dailyReviewTarget', Number(event.target.value) || 1)}
          />
        </label>
      </section>

      <section className="quick-start">
        <p className="eyebrow">Timed sprint</p>
        <p className="muted">Translate as many words as you can before the clock hits 00:00. Default is 10 minutes.</p>
        <div className="chip-row">
          {[3, 5, 10, 15].map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`chip-btn ${settings.sprintMinutes === minutes ? 'active' : ''}`}
              onClick={() => update('sprintMinutes', minutes)}
            >
              {minutes} min
            </button>
          ))}
        </div>
        <label className="search-field">
          Custom minutes
          <input
            type="number"
            min={1}
            max={60}
            value={settings.sprintMinutes}
            onChange={(event) => update('sprintMinutes', Number(event.target.value) || 1)}
          />
        </label>
        <div className="quick-row">
          <button type="button" className="primary-btn" disabled={poolCount === 0} onClick={() => onStartSprint(settings.sprintMinutes, 'multiple-choice')}>
            Sprint · Multiple choice
          </button>
          <button type="button" className="primary-btn" disabled={poolCount === 0} onClick={() => onStartSprint(settings.sprintMinutes, 'type-answer')}>
            Sprint · Type the answer
          </button>
        </div>
      </section>

      {sprints.length > 0 ? (
        <section className="panel">
          <h3>Sprint history</h3>
          <p className="muted">Every finished sprint stays on this device, next to your other progress.</p>
          <ul className="history-list">
            {sprints.slice(0, 8).map((run) => (
              <li key={run.id}>
                <strong>{new Date(run.endedAt).toLocaleDateString()}</strong>
                <span>{run.durationMinutes} min · {run.correct}/{run.attempted} · {run.wpm.toFixed(1)} wpm</span>
                <span className="muted">{run.personalBest ? 'Personal best' : `${Math.round(run.accuracy * 100)}% accuracy`}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <h3>Test history</h3>
        <p className="muted">Browse every finished quiz, sprint, benchmark, and retest. Scores, time, achievements, and the words from each sitting stay on this device.</p>
        <button type="button" className="secondary-btn" onClick={onHistory}>Open Test History</button>
      </section>

      <section className="panel">
        <h3>Year in Words</h3>
        <p className="muted">See what you reviewed, mastered, and conquered across a year, or across every year.</p>
        <button type="button" className="secondary-btn" onClick={onYear}>Open Year in Words</button>
      </section>

      <section className="quick-start">
        <p className="eyebrow">Quick test</p>
        <div className="quick-row">
          <button type="button" className="primary-btn" onClick={() => onQuickStart(10)} disabled={poolCount === 0}>10 words</button>
          <button type="button" className="primary-btn" onClick={() => onQuickStart(25)} disabled={poolCount === 0}>25 words</button>
          <button type="button" className="primary-btn" onClick={() => onQuickStart(50)} disabled={poolCount === 0}>50 words</button>
        </div>
        <button type="button" className="secondary-btn" onClick={onBenchmark} disabled={!benchmarkReady}>100-word benchmark</button>
        <button type="button" className="secondary-btn" onClick={onDataset}>Add Word / Phrase · Dataset & Import</button>
      </section>

      <section className="panel">
        <ChoiceGroup
          label="Translation direction"
          value={settings.direction}
          onChange={(value) => update('direction', value)}
          options={[
            { value: 'vi-en', label: 'Vietnamese → English' },
            { value: 'en-vi', label: 'English → Vietnamese' },
            { value: 'mixed', label: 'Mixed' },
          ]}
        />
        <ChoiceGroup
          label="Quiz mode"
          value={settings.mode}
          onChange={(value) => update('mode', value)}
          options={[
            { value: 'multiple-choice', label: 'Multiple choice' },
            { value: 'type-answer', label: 'Type the answer' },
            { value: 'pronunciation', label: 'Pronunciation' },
          ]}
        />
        <ChoiceGroup
          label="Session length"
          value={settings.sessionLength}
          onChange={(value) => update('sessionLength', value)}
          options={[
            { value: 10, label: '10' },
            { value: 25, label: '25' },
            { value: 50, label: '50' },
            { value: 'endless', label: 'Endless' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        {settings.sessionLength === 'custom' ? (
          <label className="search-field">
            Custom word count
            <input
              type="number"
              min={1}
              max={500}
              value={settings.customCount}
              onChange={(event) => update('customCount', Number(event.target.value) || 1)}
            />
          </label>
        ) : null}
        <ChoiceGroup
          label="Phrase length"
          value={settings.lengthFilter}
          onChange={(value) => update('lengthFilter', value)}
          options={Object.entries(LENGTH_LABELS).map(([value, label]) => ({
            value: value as QuizSettings['lengthFilter'],
            label,
          }))}
        />
        <ChoiceGroup
          label="Study pool"
          value={settings.studyPool}
          onChange={(value) => update('studyPool', value)}
          options={[
            { value: 'all', label: 'All phrases' },
            { value: 'unseen', label: 'New / unseen' },
            { value: 'missed', label: 'Missed / review' },
            { value: 'starred', label: 'Starred' },
            { value: 'added', label: 'My Added Words' },
            { value: 'range', label: 'Custom # range' },
          ]}
        />
        {settings.studyPool === 'range' ? (
          <div className="range-row">
            <label>
              Start #
              <input
                type="number"
                min={1}
                value={settings.rangeStart}
                onChange={(event) => update('rangeStart', Number(event.target.value) || 1)}
              />
            </label>
            <label>
              End #
              <input
                type="number"
                min={1}
                value={settings.rangeEnd}
                onChange={(event) => update('rangeEnd', Number(event.target.value) || 1)}
              />
            </label>
          </div>
        ) : null}
        <ChoiceGroup
          label="Order"
          value={settings.order}
          onChange={(value) => update('order', value)}
          options={[
            { value: 'random', label: 'Random' },
            { value: 'sequential', label: 'Sequential' },
            { value: 'smart', label: 'Smart review' },
          ]}
        />
        <ChoiceGroup
          label="Timer"
          value={settings.timer}
          onChange={(value) => update('timer', value)}
          options={[
            { value: 0, label: 'Off' },
            { value: 10, label: '10s' },
            { value: 20, label: '20s' },
            { value: 30, label: '30s' },
          ]}
        />
        <ChoiceGroup
          label="Context"
          value={settings.contextMode}
          onChange={(value) => update('contextMode', value)}
          options={[
            { value: 'on-demand', label: 'On-demand button' },
            { value: 'auto-sentence', label: 'Auto-show sentence' },
            { value: 'auto-paragraph', label: 'Auto-show paragraph' },
            { value: 'off', label: 'Off' },
          ]}
        />

        <label className="search-field">
          Keyword / topic filter
          <input
            type="search"
            placeholder="e.g. family, ăn, work"
            value={settings.keyword}
            onChange={(event) => update('keyword', event.target.value)}
          />
        </label>

        <div className="toggle-list">
          <label>
            <input
              type="checkbox"
              checked={settings.audioEnabled}
              onChange={(event) => update('audioEnabled', event.target.checked)}
            />
            Vietnamese pronunciation button
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.autoPlayAudio}
              onChange={(event) => update('autoPlayAudio', event.target.checked)}
            />
            Auto-play audio on new cards
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.hintsEnabled}
              onChange={(event) => update('hintsEnabled', event.target.checked)}
            />
            Hint button
          </label>
        </div>
      </section>

      <div className="sticky-cta">
        <p className="muted">{poolCount.toLocaleString()} phrases match these filters</p>
        <button type="button" className="primary-btn" onClick={onStart} disabled={poolCount === 0}>
          Start session
        </button>
      </div>
    </div>
  )
}
