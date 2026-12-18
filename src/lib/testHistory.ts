import { DEFAULT_SETTINGS, LENGTH_LABELS } from './defaults'
import { lengthCategory, wordCount } from './text'
import type {
  AchievementId,
  Phrase,
  QuizMode,
  QuizSettings,
  ResultKind,
  SessionLength,
  SessionSummary,
  SprintRun,
  StudySession,
  TestAchievement,
  TestFilters,
  TestKind,
  TestRecord,
  TestSort,
  TestedWord,
} from '../types'

export const TEST_HISTORY_KEY = 'dich-quiz-tests-v1'
export const MAX_STORED_TESTS = 200
const MAX_RESPONSE = 200
const WORD_LIMITS = [Number.POSITIVE_INFINITY, 80, 30, 0]

export const TEST_ACHIEVEMENTS: Array<{ id: AchievementId; label: string }> = [
  { id: 'perfect', label: 'Perfect Score' },
  { id: 'personal-best', label: 'Personal Best' },
  { id: 'high-accuracy', label: 'High Accuracy 90%+' },
  { id: 'speed-demon', label: 'Speed Demon' },
  { id: 'benchmark-finisher', label: '100-Word Benchmark Finisher' },
  { id: 'streak-milestone', label: 'Streak Milestone' },
  { id: 'big-session', label: 'Big Session 50+' },
  { id: 'comeback', label: 'Review Master' },
]

const DIRECTION_LABEL = {
  'vi-en': 'Vietnamese → English',
  'en-vi': 'English → Vietnamese',
  mixed: 'Mixed',
} as const

const MODE_LABEL: Record<QuizMode, string> = {
  'multiple-choice': 'Multiple choice',
  'type-answer': 'Type the answer',
  pronunciation: 'Pronunciation',
}

const ORDER_LABEL = {
  random: 'Random',
  sequential: 'Sequential',
  smart: 'Smart review',
} as const

const POOL_LABEL = {
  all: 'All phrases',
  unseen: 'New / unseen',
  missed: 'Missed / review',
  starred: 'Starred',
  range: 'Custom range',
  added: 'My added words',
} as const

const KINDS = new Set<TestKind>(['quiz', 'benchmark', 'sprint', 'retest', 'pronunciation'])
const RESULTS = new Set<ResultKind>(['correct', 'incorrect', 'almost'])

export interface TestCounts {
  wordCount: number
  correct: number
  almost: number
  incorrect: number
}

export interface AchievementInput {
  kind: TestKind
  wordCount: number
  correct: number
  almost: number
  incorrect: number
  accuracy: number
  durationMs: number
  bestStreak: number
  studyPool: TestFilters['studyPool']
  sprintMinutes: number | null
  wpm: number | null
  prior: TestRecord[]
}

export interface TestDraft {
  id: string
  startedAt: number
  endedAt: number
  kind: TestKind
  settings: QuizSettings
  bestStreak: number
  words: TestedWord[]
  counts?: TestCounts
  sprintMinutes: number | null
  wpm: number | null
  prior: TestRecord[]
  label?: string
}

export interface TestQuery {
  kind: TestKind | 'all'
  achievement: AchievementId | 'all'
}

export interface TestSummaryStats {
  totalTests: number
  averageAccuracy: number | null
  totalDurationMs: number
  totalAchievements: number
}

export function formatTestDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    const parts = [`${hours}h`]
    if (minutes > 0) parts.push(`${minutes}m`)
    if (seconds > 0) parts.push(`${seconds}s`)
    return parts.join(' ')
  }
  if (minutes > 0) return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`
  return `${seconds}s`
}

export function formatTestWhen(endedAt: number): string {
  return new Date(endedAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function describeTest(input: {
  kind: TestKind
  mode: QuizMode
  sessionLength: SessionLength
  customCount: number
  wordCount: number
  studyPool: TestFilters['studyPool']
  sprintMinutes: number | null
  label?: string
}): string {
  if (input.label) return input.label
  if (input.kind === 'benchmark') {
    return input.wordCount >= 100 ? '100-Word Benchmark' : `${input.wordCount}-Word Benchmark`
  }
  if (input.kind === 'sprint') return `Timed Sprint · ${input.sprintMinutes ?? 10} min`
  if (input.kind === 'retest') {
    return input.studyPool === 'missed' ? 'Missed-word retest' : `Quick retest · ${input.wordCount}`
  }
  if (input.kind === 'pronunciation' || input.mode === 'pronunciation') {
    const count = input.sessionLength === 10 || input.sessionLength === 25 || input.sessionLength === 50
      ? input.sessionLength
      : input.wordCount
    return `Pronunciation · ${count}`
  }
  if (input.studyPool === 'missed') return 'Missed-word retest'
  if (input.sessionLength === 10 || input.sessionLength === 25 || input.sessionLength === 50) {
    return `Standard Quiz · ${input.sessionLength}`
  }
  if (input.sessionLength === 'endless') return 'Endless Quiz'
  if (input.sessionLength === 'custom') return `Custom Quiz · ${input.wordCount || input.customCount}`
  return `Quiz · ${input.wordCount}`
}

export function filtersFromSettings(settings: QuizSettings, sprintMinutes: number | null): TestFilters {
  return {
    direction: settings.direction,
    mode: settings.mode,
    sessionLength: settings.sessionLength,
    customCount: settings.customCount,
    lengthFilter: settings.lengthFilter,
    studyPool: settings.studyPool,
    order: settings.order,
    timer: settings.timer,
    keyword: settings.keyword,
    sprintMinutes,
  }
}

export function formatTestFilters(record: TestRecord): string {
  const filters = record.filters
  const parts = [
    DIRECTION_LABEL[filters.direction],
    MODE_LABEL[filters.mode],
    LENGTH_LABELS[filters.lengthFilter],
    POOL_LABEL[filters.studyPool],
    ORDER_LABEL[filters.order],
  ]
  const keyword = filters.keyword.trim()
  if (keyword) parts.push(keyword)
  if (filters.timer) parts.push(`${filters.timer}s timer`)
  return parts.join(' · ')
}

export function computeAchievements(input: AchievementInput): TestAchievement[] {
  const badges: TestAchievement[] = []
  const finished = input.wordCount >= 5
  const perfect = finished && input.correct === input.wordCount && input.incorrect === 0 && input.almost === 0
  if (perfect) badges.push({ id: 'perfect', label: 'Perfect Score' })
  else if (finished && input.accuracy >= 0.9) badges.push({ id: 'high-accuracy', label: 'High Accuracy 90%+' })

  if (isPersonalBest(input)) badges.push({ id: 'personal-best', label: 'Personal Best' })
  if (isSpeedDemon(input)) badges.push({ id: 'speed-demon', label: 'Speed Demon' })
  if (input.kind === 'benchmark' && input.wordCount >= 100) {
    badges.push({ id: 'benchmark-finisher', label: '100-Word Benchmark Finisher' })
  }
  if (input.bestStreak >= 10) badges.push({ id: 'streak-milestone', label: `Streak Milestone · ${input.bestStreak}` })
  if (input.wordCount >= 50) badges.push({ id: 'big-session', label: 'Big Session 50+' })
  if (input.studyPool === 'missed' && finished && input.accuracy >= 0.8) {
    badges.push({ id: 'comeback', label: 'Review Master' })
  }
  return badges
}

function isPersonalBest(input: AchievementInput): boolean {
  if (input.wordCount <= 0) return false
  if (input.kind === 'sprint') {
    const same = input.prior.filter((test) => (
      test.kind === 'sprint'
      && test.filters.sprintMinutes === input.sprintMinutes
      && test.wordCount > 0
    ))
    if (same.length === 0) return true
    return same.every((test) => input.correct > test.correct || (input.correct === test.correct && (input.wpm ?? 0) > (test.wpm ?? 0)))
  }
  if (input.wordCount < 5) return false
  const same = input.prior.filter((test) => test.kind === input.kind && test.wordCount >= 5)
  if (same.length === 0) return false
  return input.accuracy > Math.max(...same.map((test) => test.accuracy))
}

function isSpeedDemon(input: AchievementInput): boolean {
  if (input.wordCount < 5 || input.accuracy < 0.7 || input.durationMs <= 0) return false
  if (input.kind === 'sprint') return (input.wpm ?? 0) >= 8
  return input.wordCount >= 10 && input.durationMs / input.wordCount <= 8000 && input.accuracy >= 0.8
}

export function buildTestRecord(draft: TestDraft): TestRecord {
  const words = draft.words.map((word) => ({
    id: word.id,
    vietnamese: word.vietnamese,
    english: word.english,
    result: word.result,
    response: word.response ?? '',
  }))
  const useWords = words.length > 0
  const wordCount = useWords ? words.length : draft.counts?.wordCount ?? 0
  const correct = useWords ? words.filter((word) => word.result === 'correct').length : draft.counts?.correct ?? 0
  const almost = useWords ? words.filter((word) => word.result === 'almost').length : draft.counts?.almost ?? 0
  const incorrect = useWords ? words.filter((word) => word.result === 'incorrect').length : draft.counts?.incorrect ?? 0
  const accuracy = wordCount ? correct / wordCount : 0
  const filters = filtersFromSettings(draft.settings, draft.sprintMinutes)
  const durationMs = Math.max(0, draft.endedAt - draft.startedAt)
  const achievements = computeAchievements({
    kind: draft.kind,
    wordCount,
    correct,
    almost,
    incorrect,
    accuracy,
    durationMs,
    bestStreak: draft.bestStreak,
    studyPool: filters.studyPool,
    sprintMinutes: draft.sprintMinutes,
    wpm: draft.wpm,
    prior: draft.prior,
  })
  return {
    id: draft.id,
    startedAt: draft.startedAt,
    endedAt: draft.endedAt,
    durationMs,
    wordCount,
    correct,
    almost,
    incorrect,
    accuracy,
    score: Math.round(accuracy * 100),
    kind: draft.kind,
    label: describeTest({
      kind: draft.kind,
      mode: filters.mode,
      sessionLength: filters.sessionLength,
      customCount: filters.customCount,
      wordCount,
      studyPool: filters.studyPool,
      sprintMinutes: draft.sprintMinutes,
      label: draft.label,
    }),
    bestStreak: draft.bestStreak,
    wpm: draft.wpm,
    filters,
    achievements,
    words,
  }
}

export function sortTests(records: TestRecord[], sort: TestSort): TestRecord[] {
  const copy = [...records]
  const newest = (a: TestRecord, b: TestRecord) => b.endedAt - a.endedAt
  copy.sort((a, b) => {
    switch (sort) {
      case 'date-asc':
        return a.endedAt - b.endedAt
      case 'date-desc':
        return newest(a, b)
      case 'score-desc':
        return b.accuracy - a.accuracy || b.correct - a.correct || newest(a, b)
      case 'score-asc':
        return a.accuracy - b.accuracy || a.correct - b.correct || newest(a, b)
      case 'words-desc':
        return b.wordCount - a.wordCount || newest(a, b)
      case 'words-asc':
        return a.wordCount - b.wordCount || newest(a, b)
      case 'duration-asc':
        return a.durationMs - b.durationMs || newest(a, b)
      case 'duration-desc':
        return b.durationMs - a.durationMs || newest(a, b)
      default:
        return newest(a, b)
    }
  })
  return copy
}

export function filterTests(records: TestRecord[], query: TestQuery): TestRecord[] {
  return records.filter((record) => {
    if (query.kind !== 'all' && record.kind !== query.kind) return false
    if (query.achievement !== 'all' && !record.achievements.some((badge) => badge.id === query.achievement)) return false
    return true
  })
}

export function summarizeTests(records: TestRecord[]): TestSummaryStats {
  const wordCount = records.reduce((sum, record) => sum + record.wordCount, 0)
  const correct = records.reduce((sum, record) => sum + record.correct, 0)
  return {
    totalTests: records.length,
    averageAccuracy: wordCount ? correct / wordCount : null,
    totalDurationMs: records.reduce((sum, record) => sum + record.durationMs, 0),
    totalAchievements: records.reduce((sum, record) => sum + record.achievements.length, 0),
  }
}

export function missedWords(words: TestedWord[]): TestedWord[] {
  return words.filter((word) => word.result !== 'correct')
}

export function phrasesForRetest(words: TestedWord[], phrases: Phrase[]): Phrase[] {
  const byId = new Map(phrases.map((phrase) => [phrase.id, phrase]))
  return words.map((word) => {
    const existing = byId.get(word.id)
    if (existing) return existing
    const vietnamese = word.vietnamese
    const english = word.english
    const count = wordCount(vietnamese)
    return {
      id: word.id,
      key: `${vietnamese.toLocaleLowerCase('vi')}||${english.toLocaleLowerCase('en')}`,
      vietnamese,
      english,
      direction: 'vi-en' as const,
      wordCount: count,
      englishWordCount: wordCount(english),
      lengthCategory: lengthCategory(count),
      origin: 'added' as const,
      addedDate: '2026-12-18',
    }
  })
}

export function compactTests(records: TestRecord[], wordDetailLimit = records.length): TestRecord[] {
  const sorted = [...records].sort((a, b) => b.endedAt - a.endedAt).slice(0, MAX_STORED_TESTS)
  return sorted.map((record, index) => ({
    ...record,
    words: index < wordDetailLimit
      ? record.words.map((word) => ({
        ...word,
        vietnamese: word.vietnamese,
        english: word.english,
        response: word.response.slice(0, MAX_RESPONSE),
      }))
      : [],
  }))
}

export function rememberTest(tests: TestRecord[], next: TestRecord): TestRecord[] {
  return compactTests([next, ...tests.filter((test) => test.id !== next.id)])
}

export function loadTestsLocal(): TestRecord[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(TEST_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item) => {
      const test = normalizeTestRecord(item)
      return test ? [test] : []
    })
  } catch {
    return []
  }
}

export function saveTestsLocal(records: TestRecord[]): void {
  if (typeof localStorage === 'undefined') return
  for (const limit of WORD_LIMITS) {
    try {
      localStorage.setItem(TEST_HISTORY_KEY, JSON.stringify(compactTests(records, limit)))
      return
    } catch {
      // Quota is full. Try a smaller copy, then give up quietly.
    }
  }
}

export function seedTests(
  tests: TestRecord[],
  sessions: SessionSummary[],
  sprints: SprintRun[],
  history: StudySession[],
): TestRecord[] {
  const list = tests.map((test) => ({ ...test }))
  const events = [
    ...sessions.map((session) => ({ at: session.endedAt, session, sprint: null as SprintRun | null })),
    ...sprints.map((sprint) => ({ at: sprint.endedAt, session: null as SessionSummary | null, sprint })),
  ].sort((a, b) => a.at - b.at)

  for (const event of events) {
    const record = event.session ? testFromSession(event.session, list) : testFromSprint(event.sprint as SprintRun, list)
    const duplicate = list.some((test) => test.id === record.id || Math.abs(test.endedAt - record.endedAt) < 2000)
    if (!duplicate) list.push(record)
  }

  return list
    .map((test) => withStudyDuration(test, history))
    .sort((a, b) => b.endedAt - a.endedAt)
}

function withStudyDuration(test: TestRecord, history: StudySession[]): TestRecord {
  if (test.durationMs > 0) return test
  const match = history.find((item) => Math.abs(item.endedAt - test.endedAt) < 2000 && item.durationMs > 0)
  if (!match) return test
  const next: TestRecord = { ...test, durationMs: match.durationMs, startedAt: test.endedAt - match.durationMs }
  if (next.achievements.some((badge) => badge.id === 'speed-demon')) return next
  const speed = computeAchievements({
    kind: next.kind,
    wordCount: next.wordCount,
    correct: next.correct,
    almost: next.almost,
    incorrect: next.incorrect,
    accuracy: next.accuracy,
    durationMs: next.durationMs,
    bestStreak: next.bestStreak,
    studyPool: next.filters.studyPool,
    sprintMinutes: next.filters.sprintMinutes,
    wpm: next.wpm,
    prior: [],
  }).find((badge) => badge.id === 'speed-demon')
  return speed ? { ...next, achievements: [...next.achievements, speed] } : next
}

function testFromSession(session: SessionSummary, prior: TestRecord[]): TestRecord {
  const sessionLength: SessionLength = session.total === 10 || session.total === 25 || session.total === 50
    ? session.total
    : 'custom'
  return buildTestRecord({
    id: `quiz-${session.id}`,
    startedAt: session.endedAt,
    endedAt: session.endedAt,
    kind: session.mode === 'pronunciation' ? 'pronunciation' : 'quiz',
    settings: {
      ...DEFAULT_SETTINGS,
      direction: session.direction,
      mode: session.mode,
      sessionLength,
      customCount: session.total,
    },
    bestStreak: session.bestStreak,
    words: [],
    counts: {
      wordCount: session.total,
      correct: session.correct,
      almost: session.almost,
      incorrect: session.incorrect,
    },
    sprintMinutes: null,
    wpm: null,
    prior,
  })
}

function testFromSprint(sprint: SprintRun, prior: TestRecord[]): TestRecord {
  return buildTestRecord({
    id: `sprint-${sprint.id}`,
    startedAt: sprint.endedAt - sprint.durationMinutes * 60_000,
    endedAt: sprint.endedAt,
    kind: 'sprint',
    settings: {
      ...DEFAULT_SETTINGS,
      mode: sprint.mode,
      sessionLength: 'endless',
      customCount: sprint.attempted,
      sprintMinutes: sprint.durationMinutes,
    },
    bestStreak: 0,
    words: [],
    counts: {
      wordCount: sprint.attempted,
      correct: sprint.correct,
      almost: 0,
      incorrect: Math.max(0, sprint.attempted - sprint.correct),
    },
    sprintMinutes: sprint.durationMinutes,
    wpm: sprint.wpm,
    prior,
  })
}

export function normalizeTestRecord(raw: unknown): TestRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<TestRecord>
  if (typeof item.id !== 'string' || typeof item.endedAt !== 'number') return null
  if (!item.kind || !KINDS.has(item.kind)) return null
  const filters = normalizeFilters(item.filters)
  const words = Array.isArray(item.words) ? item.words.flatMap((word) => normalizeWord(word)) : []
  const wordCount = typeof item.wordCount === 'number' ? item.wordCount : words.length
  const correct = typeof item.correct === 'number' ? item.correct : words.filter((word) => word.result === 'correct').length
  const almost = typeof item.almost === 'number' ? item.almost : 0
  const incorrect = typeof item.incorrect === 'number' ? item.incorrect : Math.max(0, wordCount - correct - almost)
  const accuracy = typeof item.accuracy === 'number' ? item.accuracy : (wordCount ? correct / wordCount : 0)
  const durationMs = typeof item.durationMs === 'number' ? item.durationMs : 0
  const achievements = Array.isArray(item.achievements)
    ? item.achievements.flatMap((badge) => normalizeAchievement(badge))
    : []
  return {
    id: item.id,
    startedAt: typeof item.startedAt === 'number' ? item.startedAt : item.endedAt - durationMs,
    endedAt: item.endedAt,
    durationMs,
    wordCount,
    correct,
    almost,
    incorrect,
    accuracy,
    score: typeof item.score === 'number' ? item.score : Math.round(accuracy * 100),
    kind: item.kind,
    label: typeof item.label === 'string' && item.label.trim() ? item.label : describeTest({
      kind: item.kind,
      mode: filters.mode,
      sessionLength: filters.sessionLength,
      customCount: filters.customCount,
      wordCount,
      studyPool: filters.studyPool,
      sprintMinutes: filters.sprintMinutes,
    }),
    bestStreak: typeof item.bestStreak === 'number' ? item.bestStreak : 0,
    wpm: typeof item.wpm === 'number' ? item.wpm : null,
    filters,
    achievements,
    words,
  }
}

function normalizeFilters(raw: TestRecord['filters'] | undefined): TestFilters {
  const filters = raw ?? {} as Partial<TestFilters>
  const sessionLength = filters.sessionLength
  return {
    direction: filters.direction === 'en-vi' || filters.direction === 'mixed' ? filters.direction : 'vi-en',
    mode: filters.mode === 'type-answer' || filters.mode === 'pronunciation' ? filters.mode : 'multiple-choice',
    sessionLength: sessionLength === 10 || sessionLength === 25 || sessionLength === 50 || sessionLength === 'endless' || sessionLength === 'custom'
      ? sessionLength
      : 10,
    customCount: typeof filters.customCount === 'number' ? filters.customCount : 10,
    lengthFilter: filters.lengthFilter === 'words' || filters.lengthFilter === 'short' || filters.lengthFilter === 'sentence' || filters.lengthFilter === 'long'
      ? filters.lengthFilter
      : 'all',
    studyPool: filters.studyPool === 'unseen' || filters.studyPool === 'missed' || filters.studyPool === 'starred' || filters.studyPool === 'range' || filters.studyPool === 'added'
      ? filters.studyPool
      : 'all',
    order: filters.order === 'sequential' || filters.order === 'smart' ? filters.order : 'random',
    timer: filters.timer === 10 || filters.timer === 20 || filters.timer === 30 ? filters.timer : 0,
    keyword: typeof filters.keyword === 'string' ? filters.keyword : '',
    sprintMinutes: typeof filters.sprintMinutes === 'number' ? filters.sprintMinutes : null,
  }
}

function normalizeWord(raw: unknown): TestedWord[] {
  if (!raw || typeof raw !== 'object') return []
  const word = raw as Partial<TestedWord>
  if (typeof word.vietnamese !== 'string' || typeof word.english !== 'string') return []
  return [{
    id: typeof word.id === 'number' ? word.id : 0,
    vietnamese: word.vietnamese,
    english: word.english,
    result: word.result && RESULTS.has(word.result) ? word.result : 'incorrect',
    response: typeof word.response === 'string' ? word.response : '',
  }]
}

function normalizeAchievement(raw: unknown): TestAchievement[] {
  if (!raw || typeof raw !== 'object') return []
  const badge = raw as Partial<TestAchievement>
  const known = TEST_ACHIEVEMENTS.find((item) => item.id === badge.id)
  if (!known) return []
  return [{ id: known.id, label: typeof badge.label === 'string' && badge.label.trim() ? badge.label : known.label }]
}
