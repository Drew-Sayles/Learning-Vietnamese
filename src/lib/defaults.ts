import type { PhraseStats, QuizSettings } from '../types'

export const STORAGE_KEY = 'dich-quiz-v1'
export const BASELINE_DATE = '2026-12-18'
export const DEFAULT_GOOGLE_SHEET_URL = 'https://docs.google.com/spreadsheets/d/12d3OPjKc4ir08zFYjJwWZfHyTZMNyvliIrp_NU0R10k/edit'

export const DEFAULT_SETTINGS: QuizSettings = {
  direction: 'vi-en',
  mode: 'multiple-choice',
  sessionLength: 10,
  customCount: 15,
  lengthFilter: 'all',
  studyPool: 'all',
  rangeStart: 1,
  rangeEnd: 500,
  order: 'random',
  timer: 0,
  audioEnabled: true,
  autoPlayAudio: false,
  hintsEnabled: true,
  keyword: '',
  contextMode: 'on-demand',
  preferAiContext: false,
  aiProvider: 'openai',
  aiApiKey: '',
  aiEndpoint: '',
  aiModel: '',
  wordsPerDay: 10,
  retrospectiveStart: BASELINE_DATE,
  googleSheetUrl: DEFAULT_GOOGLE_SHEET_URL,
  dailyReviewTarget: 25,
  sprintMinutes: 10,
}

export function emptyStats(): PhraseStats {
  return {
    seen: 0,
    correct: 0,
    incorrect: 0,
    almost: 0,
    lastResult: null,
    lastSeen: 0,
    masteredAt: null,
    bookmarked: false,
  }
}

export const LENGTH_LABELS: Record<QuizSettings['lengthFilter'], string> = {
  all: 'All lengths',
  words: 'Words (1–2)',
  short: 'Short phrases (3–6)',
  sentence: 'Sentences (7–15)',
  long: 'Long / dialogues (16+)',
}

export function sanitizeSettings(settings: QuizSettings): QuizSettings {
  const mode = settings.mode === 'multiple-choice' || settings.mode === 'type-answer' || settings.mode === 'pronunciation'
    ? settings.mode
    : 'multiple-choice'
  const sessionLength = settings.sessionLength === 10
    || settings.sessionLength === 25
    || settings.sessionLength === 50
    || settings.sessionLength === 'endless'
    || settings.sessionLength === 'custom'
    ? settings.sessionLength
    : 10
  return {
    ...DEFAULT_SETTINGS,
    ...settings,
    mode,
    sessionLength,
    customCount: Math.max(1, Math.min(500, Number(settings.customCount) || 15)),
    wordsPerDay: Math.max(1, Math.min(50, Math.round(Number(settings.wordsPerDay) || 10))),
    retrospectiveStart: /^\d{4}-\d{2}-\d{2}$/.test(settings.retrospectiveStart) ? settings.retrospectiveStart : BASELINE_DATE,
    googleSheetUrl: settings.googleSheetUrl?.trim() || DEFAULT_GOOGLE_SHEET_URL,
    dailyReviewTarget: Math.max(1, Math.min(500, Math.round(Number(settings.dailyReviewTarget) || 25))),
    sprintMinutes: Math.max(1, Math.min(60, Math.round(Number(settings.sprintMinutes) || 10))),
  }
}

export function resolvedSessionCount(settings: QuizSettings): number | 'endless' {
  if (settings.sessionLength === 'endless') return 'endless'
  if (settings.sessionLength === 'custom') return settings.customCount
  return settings.sessionLength
}
