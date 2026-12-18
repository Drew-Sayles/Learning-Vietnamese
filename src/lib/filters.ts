import type {
  LengthCategory,
  LengthFilter,
  Phrase,
  PhraseStats,
  QuizSettings,
} from '../types'
import { collapseWhitespace, lengthCategory } from './text'
import { isMissed } from './storage'

export function categoryForDirection(phrase: Phrase, direction: QuizSettings['direction']): LengthCategory {
  if (direction === 'en-vi') return lengthCategory(phrase.englishWordCount)
  return phrase.lengthCategory
}

export function matchesLength(
  phrase: Phrase,
  filter: LengthFilter,
  direction: QuizSettings['direction'],
): boolean {
  if (filter === 'all') return true
  return categoryForDirection(phrase, direction) === filter
}

export function matchesKeyword(phrase: Phrase, keyword: string): boolean {
  const query = collapseWhitespace(keyword).toLocaleLowerCase('vi')
  if (!query) return true
  return (
    phrase.vietnamese.toLocaleLowerCase('vi').includes(query) ||
    phrase.english.toLocaleLowerCase('en').includes(query) ||
    String(phrase.id) === query
  )
}

export function filterPhrases(
  phrases: Phrase[],
  settings: QuizSettings,
  stats: Record<string, PhraseStats>,
): Phrase[] {
  return phrases.filter((phrase) => {
    if (!matchesLength(phrase, settings.lengthFilter, settings.direction)) return false
    if (!matchesKeyword(phrase, settings.keyword)) return false

    if (settings.studyPool === 'range') {
      const start = Math.min(settings.rangeStart, settings.rangeEnd)
      const end = Math.max(settings.rangeStart, settings.rangeEnd)
      if (phrase.id < start || phrase.id > end) return false
    }

    const phraseStats = stats[String(phrase.id)]
    if (settings.studyPool === 'unseen') return !phraseStats || phraseStats.seen === 0
    if (settings.studyPool === 'starred') return Boolean(phraseStats?.bookmarked)
    if (settings.studyPool === 'missed') return Boolean(phraseStats && isMissed(phraseStats))
    if (settings.studyPool === 'added') return phrase.origin === 'added' || phrase.origin === 'imported'
    return true
  })
}
