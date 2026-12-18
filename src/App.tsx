import { useEffect, useMemo, useRef, useState } from 'react'
import { DatasetPanel } from './components/DatasetPanel'
import { TestHistoryScreen } from './components/TestHistoryScreen'
import { YearInWords } from './components/YearInWords'
import { QuizScreen } from './components/QuizScreen'
import { SettingsPanel } from './components/SettingsPanel'
import { SetupScreen } from './components/SetupScreen'
import { SummaryScreen } from './components/SummaryScreen'
import { benchmarkPool, pickBenchmarkSet } from './lib/benchmark'
import { buildContextIndex } from './lib/context'
import { activePhrases, getBundledMeta, getBundledPhrases, mergePhrases } from './lib/dataset'
import { downloadText } from './lib/dataset'
import { formatDisplayDate } from './lib/dates'
import { filterPhrases } from './lib/filters'
import { sanitizeSettings } from './lib/defaults'
import { loadLiveDataset, loadStudyHistory, saveLiveDataset, saveStudyHistory } from './lib/idb'
import { buildBackup, loadHistoryLocal, parseBackup, saveHistoryLocal, seedHistory } from './lib/history'
import { buildTestRecord, loadTestsLocal, phrasesForRetest, rememberTest, saveTestsLocal, seedTests } from './lib/testHistory'
import { analyzeSyllable } from './lib/tones'
import { buildQuestions, selectSessionPhrases } from './lib/session'
import { isPersonalBest, reviewStreak, sprintAccuracy, sprintWpm, todayKey } from './lib/sprint'
import { speechSupported } from './lib/speech'
import {
  applyPhraseCleanup,
  getPhraseStats,
  loadState,
  masterySummary,
  recordReview,
  recordSession,
  recordSprint,
  resetProgress,
  saveState,
  toggleBookmark,
  updatePhraseStats,
  updateSettings,
} from './lib/storage'
import type {
  DatasetMeta,
  PersistedState,
  Phrase,
  QuizQuestion,
  QuizSettings,
  ResultKind,
  PronunciationScore,
  SessionSummary,
  SprintRun,
  StudySession,
  TestKind,
  TestRecord,
  TestedWord,
} from './types'

type View = 'setup' | 'quiz' | 'summary' | 'insights' | 'history'

interface SessionRun {
  kind: TestKind
  settings: QuizSettings
  sprintMinutes: number | null
  startedAt: number
  label?: string
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => {
    const loaded = loadState()
    return {
      ...loaded,
      tests: seedTests(loadTestsLocal(), loaded.sessions, loaded.sprints, loaded.history),
    }
  })
  const [phrases, setPhrases] = useState<Phrase[]>(() => activePhrases(state.liveDataset, state.customDataset))
  const [view, setView] = useState<View>('setup')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [datasetOpen, setDatasetOpen] = useState(false)
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [sessionCorrect, setSessionCorrect] = useState(0)
  const [sessionAlmost, setSessionAlmost] = useState(0)
  const [sessionIncorrect, setSessionIncorrect] = useState(0)
  const [sessionStreak, setSessionStreak] = useState(0)
  const [sessionBest, setSessionBest] = useState(0)
  const [missedIds, setMissedIds] = useState<number[]>([])
  const [summary, setSummary] = useState<SessionSummary | null>(null)
  const [latestTest, setLatestTest] = useState<TestRecord | null>(null)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [sprint, setSprint] = useState<{ minutes: number; startedAt: number; endsAt: number } | null>(null)
  const [sprintRun, setSprintRun] = useState<SprintRun | null>(null)
  const sprintSaved = useRef(false)
  const finishing = useRef(false)
  const historyReady = useRef(false)
  const sessionStartedAt = useRef(Date.now())
  const attempts = useRef<TestedWord[]>([])
  const toneTallies = useRef<StudySession['toneTallies']>({})
  const runRef = useRef<SessionRun | null>(null)
  const speechAvailable = speechSupported()

  useEffect(() => {
    void loadLiveDataset().then((live) => {
      if (live && live.length > 0) {
        setPhrases(activePhrases(live, null))
        setState((current) => ({ ...current, liveDataset: live }))
      }
    })
    void loadStudyHistory().then((stored) => {
      const local = loadHistoryLocal()
      const source = stored && stored.length > 0 ? stored : local
      setState((current) => {
        const history = seedHistory([...(current.history ?? []), ...(source ?? [])], current.sessions, current.sprints)
        return {
          ...current,
          history,
          tests: seedTests(current.tests, current.sessions, current.sprints, history),
        }
      })
      historyReady.current = true
    })
  }, [])

  useEffect(() => {
    if (!historyReady.current) return
    saveHistoryLocal(state.history)
    void saveStudyHistory(state.history)
  }, [state.history])

  useEffect(() => {
    saveTestsLocal(state.tests)
  }, [state.tests])

  useEffect(() => {
    saveState(state)
  }, [state])

  const filtered = useMemo(
    () => filterPhrases(phrases, state.settings, state.stats),
    [phrases, state.settings, state.stats],
  )
  const benchmarkReady = useMemo(() => benchmarkPool(phrases, false).length > 0, [phrases])
  const contextIndex = useMemo(() => buildContextIndex(phrases), [phrases])
  const mastery = masterySummary(state, phrases.length)
  const lastSession = state.sessions[0]
  const recentAccuracy = lastSession && lastSession.total > 0 ? lastSession.correct / lastSession.total : null

  function persistPhrases(
    next: Phrase[],
    meta: DatasetMeta,
    label: string,
    cleanup?: { stats: PersistedState['stats']; remap: Array<[number, number]> },
  ) {
    setPhrases(next)
    setState((current) => {
      const cleaned = cleanup ? applyPhraseCleanup(current, cleanup.stats, cleanup.remap) : current
      return {
        ...cleaned,
        liveDataset: next,
        customDataset: next,
        customDatasetLabel: label,
        datasetMeta: meta,
      }
    })
    void saveLiveDataset(next)
  }

  function openQuiz(
    nextQuestions: QuizQuestion[],
    settings: QuizSettings,
    meta: { kind: TestKind; label?: string; sprintMinutes: number | null; sprint: { minutes: number; startedAt: number; endsAt: number } | null },
  ) {
    if (nextQuestions.length === 0) return
    const startedAt = meta.sprint?.startedAt ?? Date.now()
    setQuestions(nextQuestions)
    setIndex(0)
    setSessionCorrect(0)
    setSessionAlmost(0)
    setSessionIncorrect(0)
    setSessionStreak(0)
    setSessionBest(0)
    setMissedIds([])
    setAnsweredCount(0)
    setSummary(null)
    setLatestTest(null)
    sessionStartedAt.current = startedAt
    attempts.current = []
    toneTallies.current = {}
    runRef.current = {
      kind: meta.kind,
      settings,
      sprintMinutes: meta.sprintMinutes,
      startedAt,
      label: meta.label,
    }
    setSprint(meta.sprint)
    setSprintRun(null)
    sprintSaved.current = false
    finishing.current = false
    setView('quiz')
  }

  function startSession(overrides?: Partial<QuizSettings>) {
    const settings = { ...state.settings, ...overrides }
    if (overrides) setState((current) => updateSettings(current, settings))
    const pool = filterPhrases(phrases, settings, state.stats)
    const selected = selectSessionPhrases(pool, settings, state.stats)
    const kind: TestKind = settings.mode === 'pronunciation'
      ? 'pronunciation'
      : settings.studyPool === 'missed'
        ? 'retest'
        : 'quiz'
    openQuiz(
      buildQuestions(selected, pool.length >= 8 ? pool : phrases, settings),
      settings,
      { kind, sprintMinutes: null, sprint: null },
    )
  }

  function startSprint(minutes: number, mode: 'multiple-choice' | 'type-answer') {
    const safeMinutes = Math.max(1, Math.min(60, Math.round(minutes)))
    const settings = { ...state.settings, mode, sessionLength: 'endless' as const, sprintMinutes: safeMinutes }
    setState((current) => updateSettings(current, settings))
    const pool = filterPhrases(phrases, settings, state.stats)
    const selected = selectSessionPhrases(pool, settings, state.stats)
    const startedAt = Date.now()
    openQuiz(
      buildQuestions(selected, pool.length >= 8 ? pool : phrases, settings),
      settings,
      {
        kind: 'sprint',
        sprintMinutes: safeMinutes,
        sprint: { minutes: safeMinutes, startedAt, endsAt: startedAt + safeMinutes * 60_000 },
      },
    )
  }

  function startBenchmark() {
    const selected = pickBenchmarkSet(phrases, false, 100)
    if (selected.length === 0) return
    const settings: QuizSettings = {
      ...state.settings,
      sessionLength: 'custom',
      customCount: selected.length,
      studyPool: 'all',
      lengthFilter: 'words',
      keyword: '',
    }
    openQuiz(
      buildQuestions(selected, phrases.length >= 8 ? phrases : selected, settings),
      settings,
      { kind: 'benchmark', sprintMinutes: null, sprint: null },
    )
  }

  function startRetest(words: TestedWord[], missedOnly: boolean) {
    const selected = phrasesForRetest(words, phrases)
    if (selected.length === 0) return
    const settings: QuizSettings = {
      ...state.settings,
      studyPool: missedOnly ? 'missed' : 'all',
      sessionLength: 'custom',
      customCount: selected.length,
    }
    openQuiz(
      buildQuestions(selected, phrases.length >= 8 ? phrases : selected, settings),
      settings,
      {
        kind: 'retest',
        label: missedOnly ? 'Missed-word retest' : `Quick retest · ${selected.length}`,
        sprintMinutes: null,
        sprint: null,
      },
    )
  }

  function returnHome() {
    setView('setup')
  }

  function notePronunciation(score: PronunciationScore) {
    for (const word of score.words) {
      if (!word.target || word.match === 'extra') continue
      const tone = analyzeSyllable(word.target).tone
      const current = toneTallies.current[tone] ?? { correct: 0, total: 0 }
      toneTallies.current[tone] = {
        correct: current.correct + (word.match === 'exact' ? 1 : 0),
        total: current.total + 1,
      }
    }
  }

  function applyResult(result: ResultKind, response = '', replacePrevious = false) {
    const question = questions[index]
    if (!question) return
    if (!replacePrevious) {
      attempts.current.push({
        id: question.phrase.id,
        vietnamese: question.phrase.vietnamese,
        english: question.phrase.english,
        result,
        response,
      })
    } else {
      const existing = attempts.current.findLast((item) => item.id === question.phrase.id)
      if (existing) existing.result = result
    }
    setState((current) => {
      if (!replacePrevious) return updatePhraseStats(current, question.phrase.id, result)
      const stats = getPhraseStats(current, question.phrase.id)
      const previous = stats.lastResult
      const nextStats = {
        ...stats,
        correct: stats.correct + (result === 'correct' ? 1 : 0) - (previous === 'correct' ? 1 : 0),
        incorrect: stats.incorrect + (result === 'incorrect' ? 1 : 0) - (previous === 'incorrect' ? 1 : 0),
        almost: stats.almost + (result === 'almost' ? 1 : 0) - (previous === 'almost' ? 1 : 0),
        lastResult: result,
      }
      return {
        ...current,
        stats: { ...current.stats, [String(question.phrase.id)]: nextStats },
        currentStreak: result === 'correct' ? Math.max(current.currentStreak, 1) : 0,
      }
    })

    setSessionCorrect((value) => value + (result === 'correct' ? 1 : 0) - (replacePrevious && feedbackWas('correct') ? 1 : 0))
    setSessionAlmost((value) => value + (result === 'almost' ? 1 : 0) - (replacePrevious && feedbackWas('almost') ? 1 : 0))
    setSessionIncorrect((value) => value + (result === 'incorrect' ? 1 : 0) - (replacePrevious && feedbackWas('incorrect') ? 1 : 0))
    if (!replacePrevious) {
      setAnsweredCount((value) => value + 1)
      setState((current) => recordReview(current))
    }

    if (result === 'correct') {
      setSessionStreak((value) => {
        const next = replacePrevious ? Math.max(value, 1) : value + 1
        setSessionBest((best) => Math.max(best, next))
        return next
      })
      setMissedIds((ids) => ids.filter((id) => id !== question.phrase.id))
    } else {
      setSessionStreak(0)
      setMissedIds((ids) => (ids.includes(question.phrase.id) ? ids : [...ids, question.phrase.id]))
    }
  }

  function feedbackWas(kind: ResultKind): boolean {
    const question = questions[index]
    if (!question) return false
    return getPhraseStats(state, question.phrase.id).lastResult === kind
  }

  function finishSession() {
    if (finishing.current) return
    finishing.current = true
    const endedAt = Date.now()
    const active = runRef.current
    const settings = active?.settings ?? state.settings
    const startedAt = active?.startedAt ?? sessionStartedAt.current
    const rawDuration = Math.max(0, endedAt - startedAt)
    const durationMs = sprint ? Math.min(rawDuration, sprint.minutes * 60_000) : rawDuration
    const words = attempts.current.map((word) => ({ ...word }))
    const correct = words.length ? words.filter((word) => word.result === 'correct').length : sessionCorrect
    const almost = words.length ? words.filter((word) => word.result === 'almost').length : sessionAlmost
    const incorrect = words.length ? words.filter((word) => word.result === 'incorrect').length : sessionIncorrect
    const total = words.length || answeredCount || (correct + almost + incorrect)
    const missed = words.length
      ? [...new Set(words.filter((word) => word.result !== 'correct').map((word) => word.id))]
      : missedIds
    const kind: TestKind = active?.kind ?? (sprint ? 'sprint' : settings.mode === 'pronunciation' ? 'pronunciation' : 'quiz')
    let sprintRunNext: SprintRun | null = null
    if (sprint && !sprintSaved.current) {
      sprintSaved.current = true
      const attempted = correct + almost + incorrect
      const draft = {
        durationMinutes: sprint.minutes,
        attempted,
        correct,
        wpm: sprintWpm(attempted, durationMs),
      }
      sprintRunNext = {
        id: `${endedAt}`,
        endedAt,
        ...draft,
        accuracy: sprintAccuracy(correct, attempted),
        mode: settings.mode === 'type-answer' ? 'type-answer' : 'multiple-choice',
        personalBest: isPersonalBest(state.sprints, draft),
      }
      setSprintRun(sprintRunNext)
      setSprint(null)
    }
    const wordIds = words.map((word) => word.id)
    const toneValues = Object.values(toneTallies.current)
    const toneTotal = toneValues.reduce((sum, item) => sum + (item?.total ?? 0), 0)
    const toneCorrect = toneValues.reduce((sum, item) => sum + (item?.correct ?? 0), 0)
    const studyKind: StudySession['kind'] = kind === 'sprint'
      ? 'sprint'
      : kind === 'benchmark'
        ? 'benchmark'
        : kind === 'pronunciation' || settings.mode === 'pronunciation'
          ? 'pronunciation'
          : 'quiz'
    const study: StudySession = {
      id: `study-${endedAt}`,
      endedAt,
      kind: studyKind,
      mode: settings.mode,
      count: total,
      correct,
      accuracy: total ? correct / total : 0,
      durationMs,
      toneScore: toneTotal ? toneCorrect / toneTotal : null,
      toneTallies: toneTallies.current,
      masteredIds: wordIds.filter((id) => {
        const stats = state.stats[String(id)]
        return Boolean(stats && stats.correct >= 3 && stats.lastResult === 'correct')
      }),
      missedIds: missed,
      wordIds,
      wpm: kind === 'sprint' ? sprintWpm(correct + almost + incorrect, durationMs) : null,
    }
    const nextSummary: SessionSummary = {
      id: `${endedAt}`,
      endedAt,
      mode: settings.mode,
      direction: settings.direction,
      total,
      correct,
      almost,
      incorrect,
      bestStreak: sessionBest,
      missedIds: missed,
    }
    const testRecord = buildTestRecord({
      id: `test-${endedAt.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      startedAt: endedAt - durationMs,
      endedAt,
      kind,
      settings,
      bestStreak: sessionBest,
      words,
      counts: { wordCount: total, correct, almost, incorrect },
      sprintMinutes: active?.sprintMinutes ?? sprint?.minutes ?? null,
      wpm: study.wpm,
      prior: state.tests,
      label: active?.label,
    })
    setSummary(nextSummary)
    setLatestTest(testRecord)
    setState((current) => {
      const withSprint = sprintRunNext ? recordSprint(current, sprintRunNext) : current
      return {
        ...recordSession(withSprint, nextSummary),
        history: [study, ...withSprint.history],
        tests: rememberTest(withSprint.tests, testRecord),
      }
    })
    setView('summary')
  }

  function leaveSession() {
    const answered = answeredCount || (sessionCorrect + sessionAlmost + sessionIncorrect)
    if (answered === 0 && !sprint) {
      setView('setup')
      return
    }
    const message = sprint
      ? 'End this sprint? Answers so far will be saved.'
      : 'End this session? Answers so far will be saved.'
    if (!window.confirm(message)) return
    finishSession()
  }

  function goNext() {
    if (index + 1 >= questions.length) finishSession()
    else setIndex((value) => value + 1)
  }

  const current = questions[index]
  const missedPhrases = (summary?.missedIds ?? [])
    .map((id) => phrases.find((phrase) => phrase.id === id))
    .filter((phrase): phrase is Phrase => Boolean(phrase))

  return (
    <div className="app-shell">
      {view === 'setup' ? (
        <SetupScreen
          settings={state.settings}
          phraseCount={phrases.length}
          datasetLabel={state.customDatasetLabel ?? `Bundled ${getBundledMeta().source} · Vietnamese sheet`}
          lastSyncedLabel={formatDisplayDate(state.datasetMeta.lastSyncedAt)}
          poolCount={filtered.length}
          mastery={mastery}
          bestStreak={state.bestStreak}
          recentAccuracy={recentAccuracy}
          onChange={(settings) => setState((currentState) => updateSettings(currentState, settings))}
          onStart={() => startSession()}
          onQuickStart={(count) => startSession({ sessionLength: count })}
          onSettings={() => setSettingsOpen(true)}
          onDataset={() => setDatasetOpen(true)}
          reviewsToday={state.reviewsByDay[todayKey()] ?? 0}
          reviewStreakCount={reviewStreak(state.reviewsByDay, state.settings.dailyReviewTarget)}
          sprints={state.sprints}
          onStartSprint={startSprint}
          onYear={() => setView('insights')}
          onHistory={() => setView('history')}
          onBenchmark={startBenchmark}
          benchmarkReady={benchmarkReady}
        />
      ) : null}

      {view === 'insights' ? (
        <YearInWords
          history={state.history}
          phrases={phrases}
          stats={state.stats}
          reviewsByDay={state.reviewsByDay}
          onBack={returnHome}
        />
      ) : null}

      {view === 'history' ? (
        <TestHistoryScreen
          tests={state.tests}
          onBack={returnHome}
          onRetest={startRetest}
        />
      ) : null}

      {view === 'quiz' && current ? (
        <QuizScreen
          questions={questions}
          settings={state.settings}
          index={index}
          stats={getPhraseStats(state, current.phrase.id)}
          contextIndex={contextIndex}
          speechAvailable={speechAvailable}
          sessionStreak={sessionStreak}
          onBookmark={() => setState((currentState) => toggleBookmark(currentState, current.phrase.id))}
          onGrade={(result, response) => applyResult(result, response ?? '')}
          onOverrideCorrect={() => applyResult('correct', '', true)}
          onNext={goNext}
          onExit={leaveSession}
          onSettings={() => setSettingsOpen(true)}
          sprintEndsAt={sprint?.endsAt ?? null}
          onSprintExpire={finishSession}
          onPronunciationDetail={notePronunciation}
        />
      ) : null}

      {view === 'summary' && summary ? (
        <SummaryScreen
          summary={summary}
          missedPhrases={missedPhrases}
          onReviewMissed={() => startSession({ studyPool: 'missed', sessionLength: 'endless' })}
          onHome={returnHome}
          sprint={sprintRun}
          testRecord={latestTest}
        />
      ) : null}

      <SettingsPanel
        open={settingsOpen}
        settings={state.settings}
        onClose={() => setSettingsOpen(false)}
        onChange={(settings) => setState((currentState) => updateSettings(currentState, settings))}
        onResetProgress={() => setState((currentState) => resetProgress(currentState))}
        onExportBackup={() => {
          const backup = buildBackup({
            settings: state.settings,
            stats: state.stats,
            sessions: state.sessions,
            sprints: state.sprints,
            reviewsByDay: state.reviewsByDay,
            history: state.history,
            tests: state.tests,
            datasetMeta: state.datasetMeta,
            addedPhrases: phrases.filter((phrase) => phrase.origin !== 'bundled'),
            currentStreak: state.currentStreak,
            bestStreak: state.bestStreak,
          })
          downloadText(`dich-study-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), 'application/json')
        }}
        onRestoreBackup={async (file) => {
          const backup = parseBackup(await file.text())
          const merged = mergePhrases(getBundledPhrases(), backup.addedPhrases, 'merge')
          setPhrases(merged.phrases)
          await saveLiveDataset(merged.phrases)
          saveHistoryLocal(backup.history)
          await saveStudyHistory(backup.history)
          saveTestsLocal(backup.tests)
          setState((current) => ({
            ...current,
            settings: sanitizeSettings({ ...current.settings, ...backup.settings }),
            stats: backup.stats,
            sessions: backup.sessions,
            sprints: backup.sprints,
            reviewsByDay: backup.reviewsByDay,
            history: backup.history,
            tests: backup.tests,
            datasetMeta: backup.datasetMeta ?? current.datasetMeta,
            currentStreak: backup.currentStreak,
            bestStreak: backup.bestStreak,
            liveDataset: merged.phrases,
          }))
        }}
      />

      <DatasetPanel
        open={datasetOpen}
        phrases={phrases}
        stats={state.stats}
        meta={state.datasetMeta}
        onClose={() => setDatasetOpen(false)}
        onDatasetChange={persistPhrases}
      />
    </div>
  )
}
