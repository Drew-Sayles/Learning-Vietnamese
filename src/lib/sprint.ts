import type { SprintRun } from '../types'

export function sprintAccuracy(correct: number, attempted: number): number {
  if (attempted <= 0) return 0
  return correct / attempted
}

export function sprintWpm(attempted: number, elapsedMs: number): number {
  const minutes = Math.max(elapsedMs, 1000) / 60000
  return attempted / minutes
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function isPersonalBest(previous: SprintRun[], run: Pick<SprintRun, 'durationMinutes' | 'attempted' | 'correct' | 'wpm'>): boolean {
  if (run.attempted <= 0) return false
  const sameDuration = previous.filter((item) => item.durationMinutes === run.durationMinutes && item.attempted > 0)
  if (sameDuration.length === 0) return true
  return sameDuration.every((item) => run.correct > item.correct || (run.correct === item.correct && run.wpm > item.wpm))
}

export function todayKey(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function shiftKey(iso: string, delta: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, (month || 1) - 1, day || 1)
  date.setDate(date.getDate() + delta)
  return todayKey(date)
}

export function reviewStreak(reviewsByDay: Record<string, number>, target: number, today = todayKey()): number {
  let cursor = (reviewsByDay[today] ?? 0) >= target ? today : shiftKey(today, -1)
  let streak = 0
  while ((reviewsByDay[cursor] ?? 0) >= target) {
    streak += 1
    cursor = shiftKey(cursor, -1)
  }
  return streak
}

export function dailyEncouragement(reviewed: number, target: number): string {
  if (target <= 0) return 'Set a daily review goal to build the habit.'
  if (reviewed >= target) return `Daily goal reached: ${reviewed} words reviewed. The streak is alive.`
  const left = target - reviewed
  if (reviewed === 0) return `Today's goal is ${target} words. The first one starts the streak.`
  if (reviewed / target >= 0.8) return `Only ${left} more to hit today's ${target}.`
  return `${reviewed} of ${target} reviewed today. ${left} still to go.`
}
