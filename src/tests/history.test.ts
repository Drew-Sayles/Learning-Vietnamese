import { describe, expect, it } from 'vitest'
import { buildBackup, formatDuration, longestStreak, parseBackup, seedHistory, yearInsights } from '../lib/history'
import { DEFAULT_SETTINGS } from '../lib/defaults'
import { baselineMeta } from '../lib/dates'
import type { Phrase, PhraseStats, StudySession } from '../types'

function session(partial: Partial<StudySession> & Pick<StudySession, 'id' | 'endedAt'>): StudySession {
  return {
    kind: 'quiz',
    mode: 'multiple-choice',
    count: 10,
    correct: 8,
    accuracy: 0.8,
    durationMs: 120_000,
    toneScore: null,
    toneTallies: {},
    masteredIds: [],
    missedIds: [],
    wordIds: [],
    wpm: null,
    ...partial,
  }
}

const phrase: Phrase = {
  id: 1,
  key: 'tiếc nuối||regret',
  vietnamese: 'tiếc nuối',
  english: 'regret',
  direction: 'vi-en',
  wordCount: 2,
  englishWordCount: 1,
  lengthCategory: 'words',
  origin: 'bundled',
  addedDate: '2026-12-18',
}

describe('year in words', () => {
  it('counts a year and ignores other years', () => {
    const history = [
      session({ id: 'a', endedAt: Date.parse('2026-03-02T12:00:00'), count: 10, wordIds: [1, 2] }),
      session({ id: 'b', endedAt: Date.parse('2027-01-04T12:00:00'), count: 4, wordIds: [3] }),
    ]
    const stats: Record<string, PhraseStats> = {
      '1': { seen: 4, correct: 3, incorrect: 1, almost: 0, lastResult: 'correct', lastSeen: 1, masteredAt: Date.parse('2026-03-02T12:00:00'), bookmarked: false },
    }
    const insights = yearInsights(history, [phrase], stats, { '2026-03-01': 2, '2026-03-02': 4 }, 2026)
    expect(insights.reviewed).toBe(10)
    expect(insights.uniquePracticed).toBe(2)
    expect(insights.mastered).toBe(1)
    expect(insights.conquered.map((item) => item.id)).toEqual([1])
    expect(insights.practiced[0]?.phrase.id).toBe(1)
    expect(insights.months[2]?.reviewed).toBe(10)
    expect(insights.longestStreak).toBe(2)
  })

  it('shows short practice time in seconds', () => {
    expect(formatDuration(18_000)).toBe('18 sec')
    expect(formatDuration(120_000)).toBe('2 min')
  })

  it('measures the longest consecutive review streak', () => {
    expect(longestStreak(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20'])).toBe(3)
  })

  it('does not seed a session that was already saved', () => {
    const endedAt = Date.parse('2026-12-18T15:00:00')
    const seeded = seedHistory(
      [session({ id: 'study-1', endedAt, kind: 'quiz' })],
      [{ id: '1', endedAt, mode: 'multiple-choice', direction: 'vi-en', total: 10, correct: 8, almost: 0, incorrect: 2, bestStreak: 3, missedIds: [] }],
      [],
    )
    expect(seeded).toHaveLength(1)
  })

  it('round-trips a study backup', () => {
    const backup = buildBackup({
      settings: DEFAULT_SETTINGS,
      stats: {},
      sessions: [],
      sprints: [],
      reviewsByDay: { '2026-12-18': 3 },
      history: [session({ id: 'a', endedAt: Date.parse('2026-12-18T15:00:00') })],
      datasetMeta: baselineMeta(5862),
      addedPhrases: [],
      currentStreak: 1,
      bestStreak: 2,
    })
    const restored = parseBackup(JSON.stringify(backup))
    expect(restored.history).toHaveLength(1)
    expect(restored.reviewsByDay['2026-12-18']).toBe(3)
  })
})
