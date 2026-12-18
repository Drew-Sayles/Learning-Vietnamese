import type {
  OrderMode,
  Phrase,
  PhraseDirection,
  PhraseStats,
  QuizQuestion,
  QuizSettings,
} from '../types'
import { shuffle, stripPunctuation, uniqueBy } from './text'

function promptAndAnswer(phrase: Phrase, direction: PhraseDirection) {
  return direction === 'vi-en'
    ? { prompt: phrase.vietnamese, answer: phrase.english }
    : { prompt: phrase.english, answer: phrase.vietnamese }
}

function resolveDirection(settings: QuizSettings, random: () => number): PhraseDirection {
  if (settings.direction === 'mixed') return random() < 0.5 ? 'vi-en' : 'en-vi'
  return settings.direction
}

function smartScore(phrase: Phrase, stats: Record<string, PhraseStats>, random: () => number): number {
  const current = stats[String(phrase.id)]
  if (!current || current.seen === 0) return 300 + random()
  if (current.lastResult === 'incorrect') return 240 + random()
  if (current.lastResult === 'almost') return 200 + random()
  if (current.incorrect + current.almost > current.correct) return 160 + random()
  return 40 + random() * 20 - current.correct
}

export function orderPhrases(
  phrases: Phrase[],
  order: OrderMode,
  stats: Record<string, PhraseStats>,
  random: () => number = Math.random,
): Phrase[] {
  if (order === 'sequential') return [...phrases].sort((a, b) => a.id - b.id)
  if (order === 'smart') {
    return [...phrases].sort((a, b) => smartScore(b, stats, random) - smartScore(a, stats, random))
  }
  return shuffle(phrases, random)
}

function similarDistractors(
  target: Phrase,
  pool: Phrase[],
  direction: PhraseDirection,
  random: () => number,
): string[] {
  const answerOf = (phrase: Phrase) => (direction === 'vi-en' ? phrase.english : phrase.vietnamese)
  const targetAnswer = stripPunctuation(answerOf(target))
  const targetCount = direction === 'vi-en' ? target.englishWordCount : target.wordCount
  const targetCategory = direction === 'vi-en'
    ? target.englishWordCount <= 2
      ? 'words'
      : target.englishWordCount <= 6
        ? 'short'
        : target.englishWordCount <= 15
          ? 'sentence'
          : 'long'
    : target.lengthCategory

  const ranked = pool
    .filter((phrase) => phrase.id !== target.id && stripPunctuation(answerOf(phrase)) !== targetAnswer)
    .map((phrase) => {
      const count = direction === 'vi-en' ? phrase.englishWordCount : phrase.wordCount
      const category = direction === 'vi-en'
        ? phrase.englishWordCount <= 2
          ? 'words'
          : phrase.englishWordCount <= 6
            ? 'short'
            : phrase.englishWordCount <= 15
              ? 'sentence'
              : 'long'
        : phrase.lengthCategory
      const categoryPenalty = category === targetCategory ? 0 : 8
      return { phrase, score: Math.abs(count - targetCount) + categoryPenalty + random() }
    })
    .sort((a, b) => a.score - b.score)

  return uniqueBy(ranked, (item) => stripPunctuation(answerOf(item.phrase)))
    .slice(0, 3)
    .map((item) => answerOf(item.phrase))
}

export function buildThreeChoices(
  phrase: Phrase,
  pool: Phrase[],
  direction: PhraseDirection,
  random: () => number = Math.random,
): string[] {
  const answer = direction === 'vi-en' ? phrase.english : phrase.vietnamese
  return shuffle([answer, ...similarDistractors(phrase, pool, direction, random).slice(0, 2)], random)
}

export function buildQuestions(
  selected: Phrase[],
  pool: Phrase[],
  settings: QuizSettings,
  random: () => number = Math.random,
): QuizQuestion[] {
  const distractorPool = pool.length >= 8 ? pool : selected
  return selected.map((phrase) => {
    const direction = resolveDirection(settings, random)
    const { prompt, answer } = promptAndAnswer(phrase, direction)
    const choices = settings.mode === 'multiple-choice'
      ? shuffle([answer, ...similarDistractors(phrase, distractorPool, direction, random)], random)
      : buildThreeChoices(phrase, distractorPool, direction, random)
    return { phrase, direction, prompt, answer, choices }
  })
}

export function selectSessionPhrases(
  filtered: Phrase[],
  settings: QuizSettings,
  stats: Record<string, PhraseStats>,
  random: () => number = Math.random,
): Phrase[] {
  const ordered = orderPhrases(filtered, settings.order, stats, random)
  if (settings.sessionLength === 'endless') return ordered
  const count = settings.sessionLength === 'custom' ? settings.customCount : settings.sessionLength
  return ordered.slice(0, count)
}
