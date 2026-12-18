import readXlsxFile, { readSheetNames } from 'read-excel-file'
import type { Phrase } from '../types'
import { normalizeImportedPhrase } from './dataset'
import { nfc } from './text'

type Cell = string | number | boolean | Date | null | undefined

function cellText(value: Cell): string {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString()
  return nfc(String(value))
}

function headerIndex(headers: string[], names: string[]): number {
  return headers.findIndex((header) => names.includes(header))
}

export function phrasesFromTable(rows: Cell[][]): Phrase[] {
  if (rows.length === 0) return []
  const headers = rows[0].map((cell) => cellText(cell).toLocaleLowerCase('en'))
  const idIdx = headerIndex(headers, ['#', 'id', 'index', 'no', 'number'])
  const viIdx = headerIndex(headers, ['vietnamese', 'vi', 'tiếng việt', 'tieng viet'])
  const enIdx = headerIndex(headers, ['english', 'en'])
  const dirIdx = headerIndex(headers, ['direction', 'dir'])

  const looksLikeHeader = viIdx >= 0 && enIdx >= 0
  const dataRows = looksLikeHeader ? rows.slice(1) : rows
  const vietnameseIndex = looksLikeHeader ? viIdx : 1
  const englishIndex = looksLikeHeader ? enIdx : 2
  const idIndex = looksLikeHeader ? idIdx : 0
  const directionIndex = looksLikeHeader ? dirIdx : 3

  const phrases: Phrase[] = []
  dataRows.forEach((row, index) => {
    const phrase = normalizeImportedPhrase(
      {
        id: idIndex >= 0 ? Number(cellText(row[idIndex]) || index + 1) : index + 1,
        vietnamese: cellText(row[vietnameseIndex]),
        english: cellText(row[englishIndex]),
        direction: directionIndex >= 0 ? cellText(row[directionIndex]) : 'Vietnamese → English',
      },
      index + 1,
    )
    if (phrase) phrases.push(phrase)
  })
  return phrases
}

export function parseCsv(text: string): Cell[][] {
  const rows: string[][] = []
  let current = ''
  let row: string[] = []
  let quoted = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]
    if (quoted) {
      if (char === '"' && next === '"') {
        current += '"'
        i += 1
      } else if (char === '"') {
        quoted = false
      } else {
        current += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(current)
      current = ''
    } else if (char === '\n') {
      row.push(current)
      rows.push(row)
      row = []
      current = ''
    } else if (char !== '\r') {
      current += char
    }
  }
  if (current || row.length) {
    row.push(current)
    rows.push(row)
  }
  return rows.filter((entry) => entry.some((cell) => cell.trim()))
}

export async function importSpreadsheet(file: File): Promise<Phrase[]> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) {
    return phrasesFromTable(parseCsv(await file.text()))
  }
  if (name.endsWith('.xlsx')) {
    const sheets = await readSheetNames(file)
    const vietnameseSheet = sheets.find((sheet) => sheet.toLowerCase() === 'vietnamese')
    const rows = vietnameseSheet
      ? await readXlsxFile(file, { sheet: vietnameseSheet })
      : await readXlsxFile(file)
    return phrasesFromTable(rows as Cell[][])
  }
  throw new Error('Please choose a .xlsx or .csv file.')
}
