import { DEFAULT_SETTINGS, STORAGE_KEY, emptyStats, sanitizeSettings } from './defaults'
import { baselineMeta } from './dates'
import { getBundledMeta } from './dataset'
import type {
  DatasetMeta,
  PersistedState,
  PhraseStats,
  QuizSettings,
  ResultKind,
  SessionSummary,
  SprintRun,
} from '../types'

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

export function defaultState(): PersistedState {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    stats: {},
    currentStreak: 0,
    bestStreak: 0,
    sessions: [],
    customDataset: null,
    customDatasetLabel: null,
    liveDataset: null,
    datasetMeta: baselineMeta(getBundledMeta().count),
    sprints: [],
    reviewsByDay: {},
    history: [],
    tests: [],
  }
}

export function loadState(): PersistedState {
  if (!canUseStorage()) return defaultState()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      ...defaultState(),
      ...parsed,
      version: 1,
      settings: sanitizeSettings({ ...DEFAULT_SETTINGS, ...parsed.settings }),
      stats: parsed.stats ?? {},
      sessions: parsed.sessions ?? [],
      liveDataset: parsed.liveDataset ?? null,
      datasetMeta: parsed.datasetMeta ?? baselineMeta(getBundledMeta().count),
      sprints: parsed.sprints ?? [],
      reviewsByDay: parsed.reviewsByDay ?? {},
      history: parsed.history ?? [],
      tests: [],
    }
  } catch {
    return defaultState()
  }
}

export function saveState(state: PersistedState): void {
  if (!canUseStorage()) return
  const { history, tests, ...persisted } = state
  void history
  void tests
  localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted))
}

export function getPhraseStats(state: PersistedState, id: number): PhraseStats {
  return state.stats[String(id)] ?? emptyStats()
}

function nextWillMaster(current: PhraseStats, result: ResultKind): boolean {
  const correct = current.correct + (result === 'correct' ? 1 : 0)
  return !current.masteredAt && correct >= 3 && result === 'correct'
}

export function updatePhraseStats(
  state: PersistedState,
  id: number,
  result: ResultKind,
): PersistedState {
  const current = getPhraseStats(state, id)
  const next: PhraseStats = {
    ...current,
    seen: current.seen + 1,
    correct: current.correct + (result === 'correct' ? 1 : 0),
    incorrect: current.incorrect + (result === 'incorrect' ? 1 : 0),
    almost: current.almost + (result === 'almost' ? 1 : 0),
    lastResult: result,
    lastSeen: Date.now(),
    masteredAt: current.masteredAt ?? (nextWillMaster(current, result) ? Date.now() : null),
  }
  const currentStreak = result === 'correct' ? state.currentStreak + 1 : 0
  return {
    ...state,
    stats: { ...state.stats, [String(id)]: next },
    currentStreak,
    bestStreak: Math.max(state.bestStreak, currentStreak),
  }
}

export function toggleBookmark(state: PersistedState, id: number): PersistedState {
  const current = getPhraseStats(state, id)
  return {
    ...state,
    stats: {
      ...state.stats,
      [String(id)]: { ...current, bookmarked: !current.bookmarked },
    },
  }
}

export function recordReview(state: PersistedState, now = new Date()): PersistedState {
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return {
    ...state,
    reviewsByDay: { ...state.reviewsByDay, [key]: (state.reviewsByDay[key] ?? 0) + 1 },
  }
}

export function recordSprint(state: PersistedState, run: SprintRun): PersistedState {
  return { ...state, sprints: [run, ...state.sprints].slice(0, 40) }
}

export function recordSession(state: PersistedState, summary: SessionSummary): PersistedState {
  return {
    ...state,
    sessions: [summary, ...state.sessions].slice(0, 30),
  }
}

export function updateSettings(state: PersistedState, settings: QuizSettings): PersistedState {
  return { ...state, settings }
}

export function applyPhraseCleanup(
  state: PersistedState,
  stats: Record<string, PhraseStats>,
  remap: Array<[number, number]>,
): PersistedState {
  const map = new Map(remap)
  const mapId = (id: number) => {
    let next = id
    const seen = new Set<number>()
    while (map.has(next) && !seen.has(next)) {
      seen.add(next)
      next = map.get(next) ?? next
    }
    return next
  }
  const uniqueIds = (ids: number[]) => [...new Set(ids.map(mapId))]
  return {
    ...state,
    stats,
    sessions: state.sessions.map((session) => ({ ...session, missedIds: uniqueIds(session.missedIds) })),
    history: state.history.map((session) => ({
      ...session,
      missedIds: uniqueIds(session.missedIds),
      masteredIds: uniqueIds(session.masteredIds),
      wordIds: uniqueIds(session.wordIds),
    })),
    tests: (state.tests ?? []).map((test) => ({
      ...test,
      words: test.words.map((word) => ({ ...word, id: mapId(word.id) })),
    })),
  }
}

export function updateDatasetMeta(state: PersistedState, datasetMeta: DatasetMeta): PersistedState {
  return { ...state, datasetMeta }
}

export function resetProgress(state: PersistedState): PersistedState {
  return {
    ...state,
    stats: {},
    currentStreak: 0,
    bestStreak: 0,
    sessions: [],
    tests: [],
  }
}

export function masterySummary(state: PersistedState, total: number) {
  let seen = 0
  let missed = 0
  let starred = 0
  let mastered = 0
  for (const stats of Object.values(state.stats)) {
    if (stats.seen > 0) seen += 1
    if (stats.bookmarked) starred += 1
    if (isMissed(stats)) missed += 1
    if (stats.correct >= 3 && stats.lastResult === 'correct') mastered += 1
  }
  return { total, seen, unseen: Math.max(total - seen, 0), missed, starred, mastered }
}

export function isMissed(stats: PhraseStats): boolean {
  if (stats.lastResult === 'incorrect' || stats.lastResult === 'almost') return true
  return stats.incorrect + stats.almost > 0 && stats.correct < 2
}
