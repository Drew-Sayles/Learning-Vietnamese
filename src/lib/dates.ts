import { BASELINE_DATE } from './defaults'

export function todayIsoDate(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function baselineMeta(total: number) {
  return {
    baselineDate: BASELINE_DATE,
    lastSyncedAt: BASELINE_DATE,
    history: [
      {
        id: 'baseline',
        at: `${BASELINE_DATE}T00:00:00.000Z`,
        date: BASELINE_DATE,
        source: 'baseline' as const,
        added: total,
        skipped: 0,
        total,
        label: 'Bundled Google Translate baseline',
      },
    ],
  }
}
