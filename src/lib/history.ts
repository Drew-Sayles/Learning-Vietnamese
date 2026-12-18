import type { Phrase, PhraseStats, QuizSettings, SessionSummary, SprintRun, StudySession, DatasetMeta, TestRecord } from '../types'
import { normalizeTestRecord } from './testHistory'
import { classifyEntry } from './tags'
import { TONE_LABEL, VIETNAMESE_TONES, type VietnameseTone } from './tones'

export interface StudyBackup {
  version: 2
  exportedAt: string
  settings: QuizSettings
  stats: Record<string, PhraseStats>
  sessions: SessionSummary[]
  sprints: SprintRun[]
  reviewsByDay: Record<string, number>
  history: StudySession[]
  tests: TestRecord[]
  datasetMeta: DatasetMeta
  addedPhrases: Phrase[]
  currentStreak: number
  bestStreak: number
}

export interface YearInsights {
  reviewed: number
  uniquePracticed: number
  mastered: number
  added: number
  practiceMs: number
  longestStreak: number
  bestBenchmark: { accuracy: number; correct: number; count: number } | null
  bestSprintWpm: number | null
  months: Array<{ label: string; reviewed: number; added: number }>
  topics: Array<{ label: string; count: number }>
  grammar: Array<{ label: string; count: number }>
  tones: Array<{ tone: VietnameseTone; label: string; accuracy: number | null; total: number }>
  conquered: Phrase[]
  practiced: Array<{ phrase: Phrase; count: number }>
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const HISTORY_KEY = 'dich-quiz-history-v1'

export function emptyToneTallies(): StudySession['toneTallies'] {
  return {}
}

export function sessionYear(endedAt: number): number {
  return new Date(endedAt).getFullYear()
}

export function inYear(isoOrTime: string | number, year: number | 'all'): boolean {
  if (year === 'all') return true
  if (typeof isoOrTime === 'number') return sessionYear(isoOrTime) === year
  return isoOrTime.startsWith(String(year))
}

function nextDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  date.setDate(date.getDate() + 1)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function longestStreak(days: string[]): number {
  const unique = [...new Set(days)].sort()
  let best = 0
  let run = 0
  let previous = ''
  for (const day of unique) {
    run = previous && nextDay(previous) === day ? run + 1 : 1
    previous = day
    best = Math.max(best, run)
  }
  return best
}

export function seedHistory(history: StudySession[], sessions: SessionSummary[], sprints: SprintRun[]): StudySession[] {
  const ids = new Set(history.map((item) => item.id))
  const seeded = [...history]
  for (const session of sessions) {
    const id = `quiz-${session.id}`
    const kind = session.mode === 'pronunciation' ? 'pronunciation' : 'quiz'
    if (ids.has(id) || seeded.some((item) => item.kind === kind && Math.abs(item.endedAt - session.endedAt) < 5000)) continue
    seeded.push({
      id,
      endedAt: session.endedAt,
      kind: session.mode === 'pronunciation' ? 'pronunciation' : 'quiz',
      mode: session.mode,
      count: session.total,
      correct: session.correct,
      accuracy: session.total ? session.correct / session.total : 0,
      durationMs: 0,
      toneScore: null,
      toneTallies: {},
      masteredIds: [],
      missedIds: session.missedIds,
      wordIds: session.missedIds,
      wpm: null,
    })
  }
  for (const sprint of sprints) {
    const id = `sprint-${sprint.id}`
    if (ids.has(id) || seeded.some((item) => item.kind === 'sprint' && Math.abs(item.endedAt - sprint.endedAt) < 5000)) continue
    seeded.push({
      id,
      endedAt: sprint.endedAt,
      kind: 'sprint',
      mode: sprint.mode,
      count: sprint.attempted,
      correct: sprint.correct,
      accuracy: sprint.accuracy,
      durationMs: sprint.durationMinutes * 60_000,
      toneScore: null,
      toneTallies: {},
      masteredIds: [],
      missedIds: [],
      wordIds: [],
      wpm: sprint.wpm,
    })
  }
  return seeded.sort((a, b) => b.endedAt - a.endedAt)
}

export function yearInsights(
  history: StudySession[],
  phrases: Phrase[],
  stats: Record<string, PhraseStats>,
  reviewsByDay: Record<string, number>,
  year: number | 'all',
): YearInsights {
  const sessions = history.filter((item) => inYear(item.endedAt, year))
  const byId = new Map(phrases.map((phrase) => [phrase.id, phrase]))
  const reviewed = sessions.reduce((sum, item) => sum + item.count, 0)
  const unique = new Set(sessions.flatMap((item) => item.wordIds))
  const masteredIds = Object.entries(stats).filter(([, value]) => (
    value.masteredAt && inYear(value.masteredAt, year) && value.correct >= 3 && value.lastResult === 'correct'
  )).map(([id]) => Number(id))
  const added = phrases.filter((phrase) => phrase.origin !== 'bundled' && inYear(phrase.addedDate, year))
  const practiceMs = sessions.reduce((sum, item) => sum + item.durationMs, 0)
  const activeDays = [
    ...Object.entries(reviewsByDay).filter(([day, count]) => count > 0 && inYear(day, year)).map(([day]) => day),
    ...sessions.map((item) => new Date(item.endedAt).toISOString().slice(0, 10)),
  ]
  const benchmarks = sessions.filter((item) => item.kind === 'benchmark' && item.count > 0)
  const bestBenchmark = benchmarks.sort((a, b) => b.accuracy - a.accuracy || b.correct - a.correct)[0]
  const sprintWpms = sessions.filter((item) => item.kind === 'sprint' && item.wpm != null).map((item) => item.wpm as number)
  const months = MONTHS.map((label, index) => {
    const reviewedCount = sessions.filter((item) => new Date(item.endedAt).getMonth() === index).reduce((sum, item) => sum + item.count, 0)
    const addedCount = added.filter((phrase) => Number(phrase.addedDate.slice(5, 7)) === index + 1).length
    return { label, reviewed: reviewedCount, added: addedCount }
  })
  const topicCounts = new Map<string, number>()
  const grammarCounts = new Map<string, number>()
  for (const id of masteredIds) {
    const phrase = byId.get(id)
    if (!phrase) continue
    const tags = classifyEntry(phrase.vietnamese, phrase.english)
    for (const topic of tags.topics) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1)
    for (const grammar of tags.grammarTypes) grammarCounts.set(grammar, (grammarCounts.get(grammar) ?? 0) + 1)
  }
  const toneTotals = new Map<VietnameseTone, ToneTallyLike>()
  for (const tone of VIETNAMESE_TONES) toneTotals.set(tone, { correct: 0, total: 0 })
  for (const session of sessions) {
    for (const [tone, tally] of Object.entries(session.toneTallies)) {
      const current = toneTotals.get(tone as VietnameseTone)
      if (!current || !tally) continue
      current.correct += tally.correct
      current.total += tally.total
    }
  }
  const counts = new Map<number, number>()
  for (const session of sessions) {
    for (const id of session.wordIds) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const conquered = Object.entries(stats)
    .filter(([, value]) => value.masteredAt && inYear(value.masteredAt, year) && value.incorrect + value.almost > 0 && value.correct >= 3)
    .map(([id]) => byId.get(Number(id)))
    .filter((phrase): phrase is Phrase => Boolean(phrase))
  const practiced = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({ phrase: byId.get(id), count }))
    .filter((item): item is { phrase: Phrase; count: number } => Boolean(item.phrase))
    .slice(0, 8)

  return {
    reviewed,
    uniquePracticed: unique.size,
    mastered: masteredIds.length,
    added: added.length,
    practiceMs,
    longestStreak: longestStreak(activeDays),
    bestBenchmark: bestBenchmark ? { accuracy: bestBenchmark.accuracy, correct: bestBenchmark.correct, count: bestBenchmark.count } : null,
    bestSprintWpm: sprintWpms.length ? Math.max(...sprintWpms) : null,
    months,
    topics: [...topicCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, count]) => ({ label, count })),
    grammar: [...grammarCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, count]) => ({ label, count })),
    tones: VIETNAMESE_TONES.map((tone) => {
      const tally = toneTotals.get(tone) ?? { correct: 0, total: 0 }
      return {
        tone,
        label: TONE_LABEL[tone],
        accuracy: tally.total ? tally.correct / tally.total : null,
        total: tally.total,
      }
    }),
    conquered: conquered.slice(0, 8),
    practiced,
  }
}

interface ToneTallyLike { correct: number; total: number }

export function buildBackup(input: Omit<StudyBackup, 'version' | 'exportedAt' | 'tests'> & { tests?: TestRecord[] }): StudyBackup {
  return { version: 2, exportedAt: new Date().toISOString(), ...input, tests: input.tests ?? [] }
}

export function parseBackup(raw: string): StudyBackup {
  const parsed = JSON.parse(raw) as Partial<StudyBackup>
  if (parsed.version !== 2 || !parsed.settings || !Array.isArray(parsed.history)) {
    throw new Error('That file is not a Dịch study backup.')
  }
  return {
    version: 2,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    settings: parsed.settings,
    stats: parsed.stats ?? {},
    sessions: parsed.sessions ?? [],
    sprints: parsed.sprints ?? [],
    reviewsByDay: parsed.reviewsByDay ?? {},
    history: parsed.history,
    tests: Array.isArray(parsed.tests) ? parsed.tests.flatMap((item) => {
      const test = normalizeTestRecord(item)
      return test ? [test] : []
    }) : [],
    datasetMeta: parsed.datasetMeta as DatasetMeta,
    addedPhrases: parsed.addedPhrases ?? [],
    currentStreak: parsed.currentStreak ?? 0,
    bestStreak: parsed.bestStreak ?? 0,
  }
}

export function loadHistoryLocal(): StudySession[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    return raw ? JSON.parse(raw) as StudySession[] : []
  } catch {
    return []
  }
}

export function saveHistoryLocal(history: StudySession[]): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch {
    // IndexedDB keeps the full copy when localStorage is full.
  }
}

export function formatDuration(ms: number): string {
  if (ms < 60_000) return `${Math.max(0, Math.round(ms / 1000))} sec`
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}
