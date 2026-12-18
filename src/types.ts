export type PhraseDirection = 'vi-en' | 'en-vi'
export type QuizDirection = 'vi-en' | 'en-vi' | 'mixed'
export type QuizMode = 'multiple-choice' | 'type-answer' | 'pronunciation'
export type SessionLength = 10 | 25 | 50 | 'endless' | 'custom'
export type LengthFilter = 'all' | 'words' | 'short' | 'sentence' | 'long'
export type LengthCategory = 'words' | 'short' | 'sentence' | 'long'
export type StudyPool = 'all' | 'unseen' | 'missed' | 'starred' | 'range' | 'added'
export type PhraseOrigin = 'bundled' | 'added' | 'imported'
export type ImportMode = 'merge' | 'replace'
export type OrderMode = 'random' | 'sequential' | 'smart'
export type TimerSeconds = 0 | 10 | 20 | 30
export type ContextMode = 'off' | 'on-demand' | 'auto-sentence' | 'auto-paragraph'
export type ContextKind = 'sentence' | 'paragraph'
export type ContextSource = 'dataset' | 'template' | 'ai'
export type AiProvider = 'openai' | 'anthropic' | 'gemini' | 'compatible'
export type ResultKind = 'correct' | 'incorrect' | 'almost'
export type PronunciationMatch = 'exact' | 'tone' | 'missed' | 'extra'

export interface Phrase {
  id: number
  key: string
  vietnamese: string
  english: string
  direction: PhraseDirection
  wordCount: number
  englishWordCount: number
  lengthCategory: LengthCategory
  origin: PhraseOrigin
  addedDate: string
}

export interface ImportLogEntry {
  id: string
  at: string
  date: string
  source: 'baseline' | 'add' | 'import-merge' | 'import-replace'
  added: number
  skipped: number
  total: number
  label: string
}

export interface DatasetMeta {
  baselineDate: string
  lastSyncedAt: string
  history: ImportLogEntry[]
}

export interface PhraseDataset {
  version: number
  source: string
  sheet: string
  count: number
  phrases: Phrase[]
}

export interface QuizSettings {
  direction: QuizDirection
  mode: QuizMode
  sessionLength: SessionLength
  customCount: number
  lengthFilter: LengthFilter
  studyPool: StudyPool
  rangeStart: number
  rangeEnd: number
  order: OrderMode
  timer: TimerSeconds
  audioEnabled: boolean
  autoPlayAudio: boolean
  hintsEnabled: boolean
  keyword: string
  contextMode: ContextMode
  preferAiContext: boolean
  aiProvider: AiProvider
  aiApiKey: string
  aiEndpoint: string
  aiModel: string
  wordsPerDay: number
  retrospectiveStart: string
  googleSheetUrl: string
  dailyReviewTarget: number
  sprintMinutes: number
}

export interface SprintRun {
  id: string
  endedAt: number
  durationMinutes: number
  attempted: number
  correct: number
  accuracy: number
  wpm: number
  mode: 'multiple-choice' | 'type-answer'
  personalBest: boolean
}

export interface PhraseStats {
  seen: number
  correct: number
  incorrect: number
  almost: number
  lastResult: ResultKind | null
  lastSeen: number
  masteredAt: number | null
  bookmarked: boolean
}

export type StudyKind = 'quiz' | 'benchmark' | 'sprint' | 'pronunciation' | 'reading'
export type TestKind = 'quiz' | 'benchmark' | 'sprint' | 'retest' | 'pronunciation'
export type AchievementId =
  | 'perfect'
  | 'personal-best'
  | 'high-accuracy'
  | 'speed-demon'
  | 'benchmark-finisher'
  | 'streak-milestone'
  | 'big-session'
  | 'comeback'
export type TestSort =
  | 'date-desc'
  | 'date-asc'
  | 'score-desc'
  | 'score-asc'
  | 'words-desc'
  | 'words-asc'
  | 'duration-asc'
  | 'duration-desc'

export interface ToneTally {
  correct: number
  total: number
}

export interface StudySession {
  id: string
  endedAt: number
  kind: StudyKind
  mode: string
  count: number
  correct: number
  accuracy: number
  durationMs: number
  toneScore: number | null
  toneTallies: Partial<Record<'ngang' | 'huyen' | 'sac' | 'hoi' | 'nga' | 'nang', ToneTally>>
  masteredIds: number[]
  missedIds: number[]
  wordIds: number[]
  wpm: number | null
}

export interface SessionSummary {
  id: string
  endedAt: number
  mode: QuizMode
  direction: QuizDirection
  total: number
  correct: number
  almost: number
  incorrect: number
  bestStreak: number
  missedIds: number[]
}

export interface TestAchievement {
  id: AchievementId
  label: string
}

export interface TestedWord {
  id: number
  vietnamese: string
  english: string
  result: ResultKind
  response: string
}

export interface TestFilters {
  direction: QuizDirection
  mode: QuizMode
  sessionLength: SessionLength
  customCount: number
  lengthFilter: LengthFilter
  studyPool: StudyPool
  order: OrderMode
  timer: TimerSeconds
  keyword: string
  sprintMinutes: number | null
}

export interface TestRecord {
  id: string
  startedAt: number
  endedAt: number
  durationMs: number
  wordCount: number
  correct: number
  almost: number
  incorrect: number
  accuracy: number
  score: number
  kind: TestKind
  label: string
  bestStreak: number
  wpm: number | null
  filters: TestFilters
  achievements: TestAchievement[]
  words: TestedWord[]
}

export interface PersistedState {
  version: 1
  settings: QuizSettings
  stats: Record<string, PhraseStats>
  currentStreak: number
  bestStreak: number
  sessions: SessionSummary[]
  customDataset: Phrase[] | null
  customDatasetLabel: string | null
  liveDataset: Phrase[] | null
  datasetMeta: DatasetMeta
  sprints: SprintRun[]
  reviewsByDay: Record<string, number>
  history: StudySession[]
  tests: TestRecord[]
}

export interface QuizQuestion {
  phrase: Phrase
  direction: PhraseDirection
  prompt: string
  answer: string
  choices: string[]
}

export interface GradeResult {
  correct: boolean
  normalizedInput: string
  normalizedExpected: string
  distance: number
}

export interface ContextExample {
  kind: ContextKind
  vietnamese: string
  english: string
  source: ContextSource
  sourceIds: number[]
}

export interface ContextIndex {
  tokenToIds: Map<string, number[]>
  phrasesById: Map<number, Phrase>
}

export interface PronunciationWordScore {
  target: string
  heard: string | null
  match: PronunciationMatch
}

export interface PronunciationScore {
  score: number
  exactCount: number
  toneCount: number
  missedCount: number
  words: PronunciationWordScore[]
  heardText: string
  alternatives: string[]
}
