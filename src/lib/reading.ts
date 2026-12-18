import type { Phrase } from '../types'
import { containsWholePhrase } from './context'
import { shuffle } from './text'

export interface ReadingParagraph {
  vietnamese: string
  english: string
  words: Phrase[]
  source: 'dataset' | 'template' | 'ai'
}

function sentenceFor(words: Phrase[]): { vietnamese: string; english: string } {
  const [first, second] = words
  if (second) {
    return {
      vietnamese: `Hôm nay tôi dùng ${first.vietnamese} khi nói về ${second.vietnamese}.`,
      english: `Today I use ${first.english} when talking about ${second.english}.`,
    }
  }
  return {
    vietnamese: `Tôi muốn nhớ từ ${first.vietnamese} trong một câu thật tự nhiên.`,
    english: `I want to remember the word ${first.english} in a natural sentence.`,
  }
}

export function selectReadingWords(pool: Phrase[], count: number, random: () => number = Math.random): Phrase[] {
  const compounds = pool.filter((phrase) => phrase.wordCount <= 2)
  const source = compounds.length >= count ? compounds : pool
  return shuffle(source, random).slice(0, count)
}

export function buildReadingParagraph(allPhrases: Phrase[], words: Phrase[]): ReadingParagraph {
  const chosen = words.filter((word) => word.vietnamese.trim())
  const used = new Set<number>()
  const sentences: Array<{ vietnamese: string; english: string }> = []

  for (const word of chosen) {
    const match = allPhrases.find((phrase) => (
      !used.has(phrase.id)
      && phrase.id !== word.id
      && phrase.wordCount >= 5
      && phrase.wordCount <= 25
      && containsWholePhrase(phrase.vietnamese, word.vietnamese)
    ))
    if (match) {
      used.add(match.id)
      sentences.push({
        vietnamese: match.vietnamese.replace(/\n+/g, ' '),
        english: match.english.replace(/\n+/g, ' '),
      })
    }
  }

  if (sentences.length < Math.min(2, chosen.length)) {
    for (let index = 0; index < chosen.length; index += 2) {
      sentences.push(sentenceFor(chosen.slice(index, index + 2)))
    }
  }

  return {
    vietnamese: sentences.map((sentence) => sentence.vietnamese).join(' '),
    english: sentences.map((sentence) => sentence.english).join(' '),
    words: chosen,
    source: used.size > 0 ? 'dataset' : 'template',
  }
}
