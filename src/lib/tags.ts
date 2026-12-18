import type { Phrase } from '../types'
import { analyzePhrase, isLexicalCompound } from './tones'
import { collapseWhitespace, tokenize } from './text'

export const GRAMMAR_TYPES = [
  'Noun',
  'Verb',
  'Adjective',
  'Adverb',
  'Pronoun',
  'Preposition / Conjunction',
  'Introduction & Greeting',
  'Phrase / Expression',
  'Sentence / Dialogue',
] as const

export const TOPICS = [
  'Distance & Space',
  'Numbers & Quantities',
  'Time & Dates',
  'People & Family',
  'Food & Drink',
  'Travel & Places',
  'Emotions & Mindset',
  'Body & Health',
  'Work & Money',
  'Nature & Weather',
  'Conversation & Politeness',
  'Everyday Actions',
] as const

export type GrammarType = (typeof GRAMMAR_TYPES)[number]
export type Topic = (typeof TOPICS)[number]

const POS = new Set<GrammarType>(['Noun', 'Verb', 'Adjective', 'Adverb', 'Pronoun', 'Preposition / Conjunction'])

const LISTS: Record<string, string[]> = {
  greeting: ['xin chào', 'chào', 'tạm biệt', 'cảm ơn', 'xin lỗi', 'hẹn gặp', 'rất vui được', 'hello', 'hi', 'goodbye', 'bye', 'thank', 'thanks', 'sorry', 'please', 'good morning', 'good night', 'good evening', 'nice to meet', 'how are you', 'excuse me'],
  pronoun: ['tôi', 'mình', 'bạn', 'anh', 'chị', 'em', 'ông', 'bà', 'cô', 'chú', 'bác', 'họ', 'chúng tôi', 'chúng ta', 'nó', 'ai', 'i', 'you', 'he', 'she', 'we', 'they', 'me', 'him', 'her', 'us', 'them', 'my', 'your'],
  prep: ['của', 'với', 'và', 'hoặc', 'nhưng', 'vì', 'nếu', 'khi', 'để', 'trong', 'trên', 'dưới', 'ngoài', 'giữa', 'từ', 'của', 'of', 'with', 'and', 'or', 'but', 'because', 'if', 'when', 'from', 'into', 'onto'],
  adverb: ['rất', 'quá', 'cũng', 'vẫn', 'luôn', 'thường', 'nhanh chóng', 'thật sự', 'hơi', 'khá', 'ngay', 'already', 'still', 'always', 'often', 'quickly', 'slowly', 'very', 'really', 'just', 'also'],
  adjective: ['đẹp', 'tốt', 'xấu', 'lớn', 'nhỏ', 'nhanh', 'chậm', 'vui', 'buồn', 'nóng', 'lạnh', 'mới', 'cũ', 'cao', 'thấp', 'dễ', 'khó', 'ngon', 'sạch', 'hạnh phúc', 'happy', 'sad', 'big', 'small', 'fast', 'slow', 'good', 'bad', 'new', 'old', 'hot', 'cold', 'beautiful', 'difficult', 'easy'],
  verb: ['đi', 'ăn', 'uống', 'làm', 'học', 'nói', 'xem', 'nghe', 'mua', 'bán', 'đến', 'về', 'muốn', 'cần', 'thích', 'yêu', 'biết', 'hiểu', 'thấy', 'nghĩ', 'ngủ', 'thấu hiểu', 'go', 'eat', 'drink', 'make', 'learn', 'say', 'see', 'hear', 'buy', 'want', 'need', 'like', 'love', 'know', 'understand', 'think', 'sleep'],
  noun: ['nhà', 'sách', 'nước', 'cơm', 'tiền', 'việc', 'người', 'ngày', 'tiếc nuối', 'regret', 'understanding', 'happiness', 'house', 'book', 'water', 'rice', 'money', 'job', 'person', 'day'],
}

const TOPIC_LISTS: Record<Topic, string[]> = {
  'Distance & Space': ['xa', 'gần', 'trên', 'dưới', 'trong', 'ngoài', 'bên', 'khoảng cách', 'đây', 'đó', 'kia', 'near', 'far', 'above', 'below', 'inside', 'outside', 'left', 'right', 'distance', 'here', 'there'],
  'Numbers & Quantities': ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'trăm', 'nghìn', 'nhiều', 'ít', 'số', 'one', 'two', 'three', 'four', 'five', 'hundred', 'thousand', 'many', 'few', 'number', 'quantity'],
  'Time & Dates': ['hôm nay', 'ngày mai', 'hôm qua', 'sáng', 'trưa', 'chiều', 'tối', 'giờ', 'phút', 'tuần', 'tháng', 'năm', 'thứ', 'today', 'tomorrow', 'yesterday', 'morning', 'afternoon', 'evening', 'hour', 'minute', 'week', 'month', 'year', 'monday', 'sunday'],
  'People & Family': ['mẹ', 'bố', 'ba', 'cha', 'anh', 'chị', 'em', 'ông', 'bà', 'gia đình', 'bạn', 'người', 'con', 'vợ', 'chồng', 'mother', 'father', 'family', 'brother', 'sister', 'friend', 'child', 'people', 'husband', 'wife'],
  'Food & Drink': ['cơm', 'phở', 'bún', 'nước', 'trà', 'cà phê', 'ăn', 'uống', 'ngon', 'bánh', 'thịt', 'cá', 'rau', 'rice', 'noodle', 'water', 'tea', 'coffee', 'food', 'eat', 'drink', 'bread', 'meat', 'fish'],
  'Travel & Places': ['đi', 'sân bay', 'khách sạn', 'đường', 'thành phố', 'nhà ga', 'xe', 'máy bay', 'biển', 'du lịch', 'travel', 'airport', 'hotel', 'city', 'road', 'station', 'car', 'plane', 'beach', 'place'],
  'Emotions & Mindset': ['vui', 'buồn', 'thương', 'nhớ', 'sợ', 'giận', 'hạnh phúc', 'tiếc nuối', 'thấu hiểu', 'yêu', 'happy', 'sad', 'love', 'fear', 'angry', 'regret', 'understanding', 'hope', 'feel', 'mind'],
  'Body & Health': ['đầu', 'tay', 'chân', 'mắt', 'bệnh', 'thuốc', 'khỏe', 'mệt', 'đau', 'bác sĩ', 'head', 'hand', 'foot', 'eye', 'sick', 'medicine', 'healthy', 'tired', 'pain', 'doctor', 'body'],
  'Work & Money': ['làm việc', 'công việc', 'tiền', 'lương', 'công ty', 'văn phòng', 'mua', 'bán', 'giá', 'work', 'job', 'money', 'salary', 'office', 'company', 'price', 'buy', 'sell'],
  'Nature & Weather': ['mưa', 'nắng', 'gió', 'trời', 'cây', 'sông', 'núi', 'biển', 'hoa', 'nóng', 'lạnh', 'rain', 'sun', 'wind', 'sky', 'tree', 'river', 'mountain', 'flower', 'weather', 'hot', 'cold'],
  'Conversation & Politeness': ['xin chào', 'cảm ơn', 'xin lỗi', 'làm ơn', 'ạ', 'vâng', 'dạ', 'please', 'thank', 'sorry', 'hello', 'excuse', 'polite'],
  'Everyday Actions': ['đi', 'ăn', 'uống', 'ngủ', 'dậy', 'rửa', 'mặc', 'mở', 'đóng', 'học', 'nói', 'go', 'eat', 'drink', 'sleep', 'wake', 'wash', 'wear', 'open', 'close', 'study'],
}

function containsTerm(text: string, tokens: string[], term: string): boolean {
  const needle = collapseWhitespace(term).toLocaleLowerCase('vi')
  if (!needle) return false
  if (needle.includes(' ')) return text.includes(needle)
  return tokens.includes(needle)
}

function hits(text: string, tokens: string[], terms: string[]): boolean {
  return terms.some((term) => containsTerm(text, tokens, term))
}

function looksLikeSentence(vietnamese: string, syllables: number): boolean {
  return syllables >= 7 || /[?!…]/.test(vietnamese) || (syllables >= 5 && /\b(là|không|có|ạ)\b/u.test(vietnamese.toLocaleLowerCase('vi')))
}

export function classifyEntry(vietnamese: string, english: string): { grammarTypes: GrammarType[]; topics: Topic[] } {
  const vi = collapseWhitespace(vietnamese).toLocaleLowerCase('vi')
  const en = collapseWhitespace(english).toLocaleLowerCase('en')
  const text = `${vi} ${en}`
  const tokens = tokenize(text)
  const syllables = analyzePhrase(vietnamese).length
  const grammar = new Set<GrammarType>()

  if (hits(text, tokens, LISTS.greeting)) grammar.add('Introduction & Greeting')
  if (hits(text, tokens, LISTS.pronoun)) grammar.add('Pronoun')
  if (hits(text, tokens, LISTS.prep) && syllables <= 2) grammar.add('Preposition / Conjunction')
  if (hits(text, tokens, LISTS.adverb) || /\b\w+ly\b/.test(en)) grammar.add('Adverb')
  if (hits(text, tokens, LISTS.adjective)) grammar.add('Adjective')
  if (hits(text, tokens, LISTS.verb) || en.startsWith('to ')) grammar.add('Verb')
  if (hits(text, tokens, LISTS.noun)) grammar.add('Noun')

  if (isLexicalCompound(vietnamese)) {
    grammar.delete('Phrase / Expression')
    grammar.delete('Sentence / Dialogue')
    if (![...grammar].some((item) => POS.has(item) || item === 'Introduction & Greeting')) grammar.add('Noun')
  } else if (looksLikeSentence(vietnamese, syllables)) {
    grammar.add('Sentence / Dialogue')
  } else {
    grammar.add('Phrase / Expression')
  }

  const topics = TOPICS.filter((topic) => hits(text, tokens, TOPIC_LISTS[topic]))
  return { grammarTypes: [...grammar], topics }
}

export function tagPhrase<T extends Pick<Phrase, 'vietnamese' | 'english'>>(phrase: T): { grammarTypes: GrammarType[]; topics: Topic[] } {
  return classifyEntry(phrase.vietnamese, phrase.english)
}
