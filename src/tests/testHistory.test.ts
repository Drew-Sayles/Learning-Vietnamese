import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../lib/defaults'
import { buildBackup, parseBackup } from '../lib/history'
import { baselineMeta } from '../lib/dates'
import { applyPhraseCleanup, defaultState, resetProgress } from '../lib/storage'
import {
  MAX_STORED_TESTS,
  buildTestRecord,
  compactTests,
  computeAchievements,
  describeTest,
  filterTests,
  formatTestDuration,
  formatTestFilters,
  loadTestsLocal,
  phrasesForRetest,
  saveTestsLocal,
  seedTests,
  sortTests,
  summarizeTests,
} from '../lib/testHistory'
import type { QuizSettings, SessionSummary, StudySession, TestRecord, TestedWord } from '../types'

function words(count: number, correctCount: number, vietnamese = 'tiếc nuối'): TestedWord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    vietnamese,
    english: 'regret',
    result: index < correctCount ? 'correct' as const : 'incorrect' as const,
    response: index < correctCount ? 'regret' : 'sorry',
  }))
}

function record(partial: {
  id: string
  endedAt: number
  startedAt?: number
  count?: number
  correct?: number
  kind?: TestRecord['kind']
  settings?: Partial<QuizSettings>
  bestStreak?: number
  prior?: TestRecord[]
  label?: string
  sprintMinutes?: number | null
  wpm?: number | null
  vietnamese?: string
}): TestRecord {
  const count = partial.count ?? 10
  const correct = partial.correct ?? 8
  const endedAt = partial.endedAt
  const startedAt = partial.startedAt ?? endedAt - 134_000
  return buildTestRecord({
    id: partial.id,
    startedAt,
    endedAt,
    kind: partial.kind ?? 'quiz',
    settings: { ...DEFAULT_SETTINGS, sessionLength: 10, ...partial.settings },
    bestStreak: partial.bestStreak ?? 3,
    words: words(count, correct, partial.vietnamese),
    sprintMinutes: partial.sprintMinutes ?? null,
    wpm: partial.wpm ?? null,
    prior: partial.prior ?? [],
    label: partial.label,
  })
}

describe('test duration and results', () => {
  it('formats elapsed time as minutes and seconds', () => {
    expect(formatTestDuration(0)).toBe('0s')
    expect(formatTestDuration(18_000)).toBe('18s')
    expect(formatTestDuration(60_000)).toBe('1m')
    expect(formatTestDuration(134_000)).toBe('2m 14s')
    expect(formatTestDuration(3_722_000)).toBe('1h 2m 2s')
  })

  it('records score, accuracy, duration, and the full Vietnamese phrase', () => {
    const saved = record({ id: 'quiz-1', endedAt: 1_800_000_000_000, count: 10, correct: 8, vietnamese: 'tiếc nuối' })
    expect(saved.durationMs).toBe(134_000)
    expect(saved.wordCount).toBe(10)
    expect(saved.correct).toBe(8)
    expect(saved.incorrect).toBe(2)
    expect(saved.accuracy).toBeCloseTo(0.8)
    expect(saved.score).toBe(80)
    expect(saved.label).toBe('Standard Quiz · 10')
    expect(saved.words[0]?.vietnamese).toBe('tiếc nuối')
    expect(saved.words[0]?.english).toBe('regret')
    expect(saved.words[0]?.response).toBe('regret')
    expect(saved.words[8]?.result).toBe('incorrect')
    expect(formatTestFilters({ ...saved, filters: { ...saved.filters, keyword: 'tiếc nuối' } })).toContain('tiếc nuối')
  })

  it('names each test mode from the settings used', () => {
    expect(describeTest({ kind: 'quiz', mode: 'multiple-choice', sessionLength: 25, customCount: 25, wordCount: 25, studyPool: 'all', sprintMinutes: null })).toBe('Standard Quiz · 25')
    expect(describeTest({ kind: 'quiz', mode: 'multiple-choice', sessionLength: 50, customCount: 50, wordCount: 50, studyPool: 'all', sprintMinutes: null })).toBe('Standard Quiz · 50')
    expect(describeTest({ kind: 'benchmark', mode: 'multiple-choice', sessionLength: 'custom', customCount: 100, wordCount: 100, studyPool: 'all', sprintMinutes: null })).toBe('100-Word Benchmark')
    expect(describeTest({ kind: 'sprint', mode: 'type-answer', sessionLength: 'endless', customCount: 12, wordCount: 12, studyPool: 'all', sprintMinutes: 10 })).toBe('Timed Sprint · 10 min')
    expect(describeTest({ kind: 'retest', mode: 'multiple-choice', sessionLength: 'custom', customCount: 4, wordCount: 4, studyPool: 'missed', sprintMinutes: null })).toBe('Missed-word retest')
    expect(describeTest({ kind: 'pronunciation', mode: 'pronunciation', sessionLength: 10, customCount: 10, wordCount: 10, studyPool: 'all', sprintMinutes: null })).toBe('Pronunciation · 10')
  })
})

describe('achievements', () => {
  const base = {
    kind: 'quiz' as const,
    wordCount: 10,
    correct: 10,
    almost: 0,
    incorrect: 0,
    accuracy: 1,
    durationMs: 134_000,
    bestStreak: 4,
    studyPool: 'all' as const,
    sprintMinutes: null,
    wpm: null,
    prior: [] as TestRecord[],
  }

  it('awards a perfect score, and high accuracy when it is short of perfect', () => {
    expect(computeAchievements(base).map((badge) => badge.id)).toContain('perfect')
    expect(computeAchievements(base).map((badge) => badge.id)).not.toContain('high-accuracy')
    const high = computeAchievements({ ...base, correct: 9, incorrect: 1, accuracy: 0.9 })
    expect(high.map((badge) => badge.id)).toContain('high-accuracy')
    expect(high.map((badge) => badge.id)).not.toContain('perfect')
  })

  it('awards personal best only when a later comparable test is better', () => {
    const first = record({ id: 'a', endedAt: 1_000, correct: 8 })
    expect(first.achievements.map((badge) => badge.id)).not.toContain('personal-best')
    const second = record({ id: 'b', endedAt: 2_000, correct: 10, prior: [first] })
    expect(second.achievements.map((badge) => badge.id)).toContain('personal-best')
    const third = record({ id: 'c', endedAt: 3_000, correct: 9, prior: [first, second] })
    expect(third.achievements.map((badge) => badge.id)).not.toContain('personal-best')
  })

  it('awards speed, benchmark, streak, big session, and review badges', () => {
    const fast = computeAchievements({ ...base, correct: 9, incorrect: 1, accuracy: 0.9, durationMs: 50_000 })
    expect(fast.map((badge) => badge.id)).toContain('speed-demon')
    const sprint = computeAchievements({ ...base, kind: 'sprint', wordCount: 8, correct: 6, incorrect: 2, accuracy: 0.75, wpm: 8.2, sprintMinutes: 10 })
    expect(sprint.map((badge) => badge.id)).toContain('personal-best')
    expect(sprint.map((badge) => badge.id)).toContain('speed-demon')
    const benchmark = computeAchievements({ ...base, kind: 'benchmark', wordCount: 100, correct: 100, accuracy: 1, bestStreak: 12 })
    expect(benchmark.map((badge) => badge.id)).toEqual(expect.arrayContaining(['perfect', 'benchmark-finisher', 'streak-milestone', 'big-session']))
    const review = computeAchievements({ ...base, studyPool: 'missed', correct: 8, incorrect: 2, accuracy: 0.8 })
    expect(review.map((badge) => badge.id)).toContain('comeback')
  })
})

describe('sorting and filtering', () => {
  const older = record({ id: 'older', endedAt: 1_000, count: 10, correct: 6, startedAt: 1_000 - 90_000 })
  const newer = record({ id: 'newer', endedAt: 5_000, count: 25, correct: 25, startedAt: 5_000 - 200_000, settings: { sessionLength: 25 } })
  const tests = [older, newer]

  it('defaults to newest first and can sort by score, length, and duration', () => {
    expect(sortTests(tests, 'date-desc').map((item) => item.id)).toEqual(['newer', 'older'])
    expect(sortTests(tests, 'date-asc').map((item) => item.id)).toEqual(['older', 'newer'])
    expect(sortTests(tests, 'score-desc').map((item) => item.id)).toEqual(['newer', 'older'])
    expect(sortTests(tests, 'score-asc').map((item) => item.id)).toEqual(['older', 'newer'])
    expect(sortTests(tests, 'words-desc').map((item) => item.id)).toEqual(['newer', 'older'])
    expect(sortTests(tests, 'words-asc').map((item) => item.id)).toEqual(['older', 'newer'])
    expect(sortTests(tests, 'duration-asc').map((item) => item.id)).toEqual(['older', 'newer'])
    expect(sortTests(tests, 'duration-desc').map((item) => item.id)).toEqual(['newer', 'older'])
    expect(tests.map((item) => item.id)).toEqual(['older', 'newer'])
  })

  it('filters by mode and achievement together', () => {
    const sprint = record({ id: 'sprint', endedAt: 9_000, kind: 'sprint', count: 8, correct: 6, sprintMinutes: 5, wpm: 4, settings: { mode: 'type-answer', sessionLength: 'endless' } })
    const all = [older, newer, sprint]
    expect(filterTests(all, { kind: 'sprint', achievement: 'all' }).map((item) => item.id)).toEqual(['sprint'])
    expect(filterTests(all, { kind: 'all', achievement: 'perfect' }).map((item) => item.id)).toEqual(['newer'])
    expect(filterTests(all, { kind: 'quiz', achievement: 'perfect' }).map((item) => item.id)).toEqual(['newer'])
  })

  it('summarizes tests, accuracy, time, and badges', () => {
    const summary = summarizeTests(tests)
    expect(summary.totalTests).toBe(2)
    expect(summary.averageAccuracy).toBeCloseTo(31 / 35)
    expect(summary.totalDurationMs).toBe(290_000)
    expect(summary.totalAchievements).toBe(tests.reduce((sum, item) => sum + item.achievements.length, 0))
  })
})

describe('persistence', () => {
  const store = new Map<string, string>()
  const memoryStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => store.clear(),
  }

  afterEach(() => {
    store.clear()
    Reflect.deleteProperty(globalThis, 'localStorage')
  })

  it('round-trips test history, including compound words, through localStorage', () => {
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage, configurable: true })
    const saved = record({ id: 'keep', endedAt: 4_000, correct: 10, vietnamese: 'tiếc nuối' })
    saveTestsLocal([saved])
    const loaded = loadTestsLocal()
    expect(loaded).toHaveLength(1)
    expect(loaded[0]?.words[0]?.vietnamese).toBe('tiếc nuối')
    expect(loaded[0]?.durationMs).toBe(134_000)
    expect(loaded[0]?.achievements.map((badge) => badge.id)).toContain('perfect')
  })

  it('keeps the newest records and drops word detail when storage is full', () => {
    let rejectWords = true
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (rejectWords && value.includes('"vietnamese"')) throw new DOMException('quota', 'QuotaExceededError')
          store.set(key, value)
        },
        removeItem: (key: string) => store.delete(key),
        clear: () => store.clear(),
      },
      configurable: true,
    })
    const many = Array.from({ length: MAX_STORED_TESTS + 5 }, (_, index) => (
      record({ id: `t-${index}`, endedAt: index + 1, count: 5, correct: 4 })
    ))
    expect(compactTests(many)).toHaveLength(MAX_STORED_TESTS)
    expect(compactTests(many)[0]?.id).toBe(`t-${MAX_STORED_TESTS + 4}`)
    expect(() => saveTestsLocal(many.slice(0, 2))).not.toThrow()
    const loaded = loadTestsLocal()
    expect(loaded).toHaveLength(2)
    expect(loaded.every((item) => item.words.length === 0)).toBe(true)
    expect(loaded[0]?.label).toBe('Standard Quiz · 10')
  })

  it('does not throw when storage rejects every write', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: () => null,
        setItem: () => {
          throw new DOMException('quota', 'QuotaExceededError')
        },
        removeItem: () => undefined,
        clear: () => undefined,
      },
      configurable: true,
    })
    expect(() => saveTestsLocal([record({ id: 'x', endedAt: 1 })])).not.toThrow()
    expect(loadTestsLocal()).toEqual([])
  })

  it('seeds older sessions once and fills duration from study history', () => {
    const endedAt = Date.parse('2026-12-18T15:00:00Z')
    const session: SessionSummary = {
      id: '1',
      endedAt,
      mode: 'multiple-choice',
      direction: 'vi-en',
      total: 10,
      correct: 9,
      almost: 0,
      incorrect: 1,
      bestStreak: 4,
      missedIds: [3],
    }
    const study: StudySession = {
      id: 'study-1',
      endedAt,
      kind: 'quiz',
      mode: 'multiple-choice',
      count: 10,
      correct: 9,
      accuracy: 0.9,
      durationMs: 134_000,
      toneScore: null,
      toneTallies: {},
      masteredIds: [],
      missedIds: [3],
      wordIds: [1],
      wpm: null,
    }
    const seeded = seedTests([], [session], [], [study])
    expect(seeded).toHaveLength(1)
    expect(seeded[0]?.label).toBe('Standard Quiz · 10')
    expect(seeded[0]?.durationMs).toBe(134_000)
    expect(seeded[0]?.score).toBe(90)
    expect(seedTests(seeded, [session], [], [study])).toHaveLength(1)
  })

  it('includes test history in a study backup and still reads older backups', () => {
    const saved = record({ id: 'backup', endedAt: 8_000, vietnamese: 'tiếc nuối' })
    const backup = buildBackup({
      settings: DEFAULT_SETTINGS,
      stats: {},
      sessions: [],
      sprints: [],
      reviewsByDay: {},
      history: [],
      tests: [saved],
      datasetMeta: baselineMeta(5862),
      addedPhrases: [],
      currentStreak: 0,
      bestStreak: 0,
    })
    expect(parseBackup(JSON.stringify(backup)).tests[0]?.words[0]?.vietnamese).toBe('tiếc nuối')
    const legacy = { ...backup }
    delete (legacy as { tests?: TestRecord[] }).tests
    expect(parseBackup(JSON.stringify(legacy)).tests).toEqual([])
  })

  it('keeps a retest phrase intact and remaps ids when duplicates are cleaned up', () => {
    const phrase = phrasesForRetest([{ id: 4, vietnamese: 'tiếc nuối', english: 'regret', result: 'incorrect', response: '' }], [])
    expect(phrase[0]?.vietnamese).toBe('tiếc nuối')
    expect(phrase[0]?.vietnamese.includes(' ')).toBe(true)
    const state = applyPhraseCleanup({
      ...defaultState(),
      tests: [record({ id: 'remap', endedAt: 3, count: 1, correct: 0 })],
    }, {}, [[1, 9]])
    expect(state.tests[0]?.words[0]?.id).toBe(9)
    expect(resetProgress(state).tests).toEqual([])
  })
})
