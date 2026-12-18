import type { Phrase } from '../types'
import { BASELINE_DATE } from './defaults'

export const DICTIONARY_GOAL = 10_000
export const MILESTONES = [6000, 6500, 7000, 7500, 8000, 9000, 10000]

export interface AcquisitionPoint {
  date: string
  added: number
  cumulative: number
}

export interface PaceGoal {
  period: 'day' | 'week'
  count: number
}

export function nextMilestone(count: number): number {
  return MILESTONES.find((milestone) => milestone > count) ?? DICTIONARY_GOAL
}

export function goalSnapshot(count: number) {
  const remaining = Math.max(DICTIONARY_GOAL - count, 0)
  const milestone = nextMilestone(count)
  const toMilestone = Math.max(milestone - count, 0)
  const percent = Math.min(100, (count / DICTIONARY_GOAL) * 100)
  return { count, remaining, milestone, toMilestone, percent }
}

export function pacePerDay(goal: PaceGoal): number {
  if (goal.count <= 0) return 0
  return goal.period === 'week' ? goal.count / 7 : goal.count
}

export function projectedGoalDate(count: number, goal: PaceGoal, from = new Date()): Date | null {
  const rate = pacePerDay(goal)
  if (rate <= 0 || count >= DICTIONARY_GOAL) return null
  return addDays(from, daysAtPace(count, rate))
}

export function wordsRemaining(count: number): number {
  return Math.max(0, DICTIONARY_GOAL - count)
}

export function daysAtPace(count: number, wordsPerDay: number): number {
  if (wordsPerDay <= 0) return 0
  return Math.ceil(wordsRemaining(count) / wordsPerDay)
}

export function addDays(from: Date, days: number): Date {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  date.setDate(date.getDate() + days)
  return date
}

export function formatPaceDuration(days: number): string {
  const whole = Math.max(0, Math.ceil(days))
  const dayLabel = `${whole.toLocaleString()} day${whole === 1 ? '' : 's'}`
  if (whole < 30) return dayLabel
  const years = Math.floor(whole / 365)
  const remainder = whole - years * 365
  const months = remainder / (365 / 12)
  if (years >= 1) return `${dayLabel} (~${years} year${years === 1 ? '' : 's'}, ${months.toFixed(1)} months)`
  return `${dayLabel} (~${(whole / (365 / 12)).toFixed(1)} months)`
}

export function inclusiveElapsedDays(start: string, today: string): number {
  const diff = Math.round((parseDay(today).getTime() - parseDay(start).getTime()) / 86_400_000)
  if (!Number.isFinite(diff) || diff < 0) return 0
  return diff + 1
}

export function dailyRate(count: number, elapsedDays: number): number | null {
  if (elapsedDays <= 0) return null
  return count / elapsedDays
}

export interface Retrospective {
  elapsedDays: number
  addedCount: number
  addedPerDay: number | null
  masteredCount: number
  masteredPerDay: number | null
  realProjectedDate: Date | null
}

export function retrospectivePace(
  phrases: Phrase[],
  masteredDates: string[],
  startDate: string,
  today: string,
  count: number,
): Retrospective {
  const elapsedDays = inclusiveElapsedDays(startDate, today)
  const addedCount = elapsedDays === 0
    ? 0
    : newWordPhrases(phrases).filter((phrase) => phrase.addedDate >= startDate && phrase.addedDate <= today).length
  const masteredCount = elapsedDays === 0
    ? 0
    : masteredDates.filter((date) => date >= startDate && date <= today).length
  const addedPerDay = dailyRate(addedCount, elapsedDays)
  const masteredPerDay = dailyRate(masteredCount, elapsedDays)
  const realProjectedDate = addedPerDay && addedPerDay > 0
    ? addDays(parseDay(today), daysAtPace(count, addedPerDay))
    : null
  return { elapsedDays, addedCount, addedPerDay, masteredCount, masteredPerDay, realProjectedDate }
}

function isoDay(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDay(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1)
}

function shiftDay(iso: string, delta: number): string {
  const date = parseDay(iso)
  date.setDate(date.getDate() + delta)
  return isoDay(date)
}

export function newWordPhrases(phrases: Phrase[]): Phrase[] {
  return phrases.filter((phrase) => phrase.origin !== 'bundled')
}

export function acquisitionSeries(phrases: Phrase[]): { daily: AcquisitionPoint[]; weekly: Array<{ label: string; added: number }> } {
  const bundled = phrases.filter((phrase) => phrase.origin === 'bundled').length || phrases.filter((phrase) => phrase.addedDate === BASELINE_DATE).length
  const addedByDay = new Map<string, number>()
  for (const phrase of newWordPhrases(phrases)) {
    addedByDay.set(phrase.addedDate, (addedByDay.get(phrase.addedDate) ?? 0) + 1)
  }
  const dates = [...new Set([BASELINE_DATE, ...addedByDay.keys()])].sort()
  let cumulative = bundled
  const daily: AcquisitionPoint[] = []
  for (const date of dates) {
    const added = addedByDay.get(date) ?? 0
    if (date === BASELINE_DATE) cumulative = bundled + added
    else cumulative += added
    daily.push({ date, added, cumulative })
  }

  const weeks = new Map<string, number>()
  for (const [date, added] of addedByDay) {
    const start = parseDay(date)
    const day = start.getDay()
    start.setDate(start.getDate() - day)
    const label = isoDay(start)
    weeks.set(label, (weeks.get(label) ?? 0) + added)
  }
  const weekly = [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, added]) => ({ label, added }))
  return { daily, weekly }
}

export function periodCounts(phrases: Phrase[], today = isoDay(new Date())) {
  const addedDates = newWordPhrases(phrases).map((phrase) => phrase.addedDate)
  const weekStart = shiftDay(today, -parseDay(today).getDay())
  const month = today.slice(0, 7)
  const thisWeek = addedDates.filter((date) => date >= weekStart && date <= today).length
  const thisMonth = addedDates.filter((date) => date.startsWith(month)).length
  const unique = [...new Set(addedDates)].sort()
  let cursor = unique.includes(today) ? today : shiftDay(today, -1)
  let streak = 0
  while (unique.includes(cursor)) {
    streak += 1
    cursor = shiftDay(cursor, -1)
  }
  return { thisWeek, thisMonth, streak }
}

export function additionMessage(before: number, after: number): string {
  const crossed = MILESTONES.filter((milestone) => before < milestone && after >= milestone)
  if (after >= DICTIONARY_GOAL) return '10,000 words. The dictionary goal is complete.'
  if (crossed.length > 0) return `Milestone reached: ${crossed[crossed.length - 1].toLocaleString()} words.`
  const snapshot = goalSnapshot(after)
  return `Only ${snapshot.toMilestone.toLocaleString()} words to hit ${snapshot.milestone.toLocaleString()}!`
}

export function practiceMessage(correct: number, total: number): string {
  if (total === 0) return 'A short session still counts. Add a new word while it is fresh.'
  const percent = Math.round((correct / total) * 100)
  if (percent >= 90) return `${percent}% this round. That vocabulary is starting to feel like yours.`
  if (percent >= 70) return `${percent}% understood. The misses are the next words worth keeping.`
  return `${percent}% this round. Review the misses, then add one new word you met today.`
}
