import { describe, expect, it } from 'vitest'
import { dailyEncouragement, isPersonalBest, reviewStreak, sprintAccuracy, sprintWpm } from '../lib/sprint'
import type { SprintRun } from '../types'

const run = (correct: number, wpm: number, minutes = 10): SprintRun => ({
  id: String(correct),
  endedAt: 0,
  durationMinutes: minutes,
  attempted: 10,
  correct,
  accuracy: correct / 10,
  wpm,
  mode: 'multiple-choice',
  personalBest: false,
})

describe('timed sprints', () => {
  it('computes accuracy and words per minute', () => {
    expect(sprintAccuracy(8, 10)).toBeCloseTo(0.8)
    expect(sprintWpm(10, 60_000)).toBeCloseTo(10)
    expect(sprintAccuracy(0, 0)).toBe(0)
  })

  it('marks a personal best only when it beats the same duration', () => {
    expect(isPersonalBest([], { durationMinutes: 10, attempted: 4, correct: 3, wpm: 0.4 })).toBe(true)
    expect(isPersonalBest([run(5, 1)], { durationMinutes: 10, attempted: 4, correct: 3, wpm: 2 })).toBe(false)
    expect(isPersonalBest([run(5, 1, 5)], { durationMinutes: 10, attempted: 4, correct: 3, wpm: 0.4 })).toBe(true)
    expect(isPersonalBest([], { durationMinutes: 10, attempted: 0, correct: 0, wpm: 0 })).toBe(false)
  })
})

describe('daily review goal', () => {
  it('counts a streak only on days that meet the target', () => {
    const streak = reviewStreak({ '2026-12-16': 25, '2026-12-17': 30, '2026-12-18': 10 }, 25, '2026-12-18')
    expect(streak).toBe(2)
    expect(reviewStreak({ '2026-12-18': 25 }, 25, '2026-12-18')).toBe(1)
  })

  it('encourages the last stretch and the finished goal', () => {
    expect(dailyEncouragement(20, 25)).toMatch(/Only 5 more/)
    expect(dailyEncouragement(25, 25)).toMatch(/Daily goal reached/)
  })
})