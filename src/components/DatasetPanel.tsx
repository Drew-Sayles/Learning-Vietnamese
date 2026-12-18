import { useRef, useState } from 'react'
import {
  appendAddedPhrases,
  downloadText,
  exportPhrasesCsv,
  exportPhrasesJson,
  mergePhrases,
  parseAddedLines,
} from '../lib/dataset'
import { formatDisplayDate, todayIsoDate } from '../lib/dates'
import {
  classifyAdditions,
  duplicateGroupCount,
  mergeEnglish,
  preferredPhrase,
  removeExactDuplicates,
  resolveVietnameseGroup,
  scanDuplicates,
  withEnglish,
  type AddConflict,
  type DuplicateScan,
} from '../lib/duplicates'
import { importSpreadsheet } from '../lib/importSpreadsheet'
import type { DatasetMeta, ImportMode, Phrase, PhraseStats } from '../types'

interface DatasetCleanup {
  stats: Record<string, PhraseStats>
  remap: Array<[number, number]>
}

interface DatasetPanelProps {
  open: boolean
  phrases: Phrase[]
  stats: Record<string, PhraseStats>
  meta: DatasetMeta
  onClose: () => void
  onDatasetChange: (phrases: Phrase[], meta: DatasetMeta, label: string, cleanup?: DatasetCleanup) => void
}

export function DatasetPanel({ open, phrases, stats, meta, onClose, onDatasetChange }: DatasetPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [vietnamese, setVietnamese] = useState('')
  const [english, setEnglish] = useState('')
  const [bulk, setBulk] = useState('')
  const [importMode, setImportMode] = useState<ImportMode>('merge')
  const [skipExistingVietnamese, setSkipExistingVietnamese] = useState(true)
  const [status, setStatus] = useState('')
  const [statusKind, setStatusKind] = useState<'ok' | 'warn' | 'error'>('ok')
  const [statusScope, setStatusScope] = useState<'add' | 'scan'>('add')
  const [busy, setBusy] = useState(false)
  const [conflicts, setConflicts] = useState<AddConflict[]>([])
  const [scan, setScan] = useState<DuplicateScan | null>(null)
  const [keptBoth, setKeptBoth] = useState<string[]>([])

  if (!open) return null

  function commit(
    nextPhrases: Phrase[],
    added: number,
    skipped: number,
    source: DatasetMeta['history'][number]['source'],
    label: string,
    cleanup?: DatasetCleanup,
  ) {
    const date = todayIsoDate()
    const nextMeta: DatasetMeta = {
      ...meta,
      lastSyncedAt: date,
      history: [
        {
          id: `${Date.now()}`,
          at: new Date().toISOString(),
          date,
          source,
          added,
          skipped,
          total: nextPhrases.length,
          label,
        },
        ...meta.history,
      ].slice(0, 40),
    }
    onDatasetChange(nextPhrases, nextMeta, `${nextPhrases.length.toLocaleString()} live phrases`, cleanup)
    setStatusScope('add')
    setStatusKind('ok')
    setStatus(`${label}: ${added} added, ${skipped} duplicates skipped. Last synced ${formatDisplayDate(date)}.`)
    if (scan) setScan(scanDuplicates(nextPhrases))
  }

  function noteUnchanged(skipped: number) {
    setStatusScope('add')
    setStatusKind('warn')
    setStatus(`Already in your dataset: ${skipped} duplicate${skipped === 1 ? '' : 's'} skipped. Last synced date unchanged.`)
  }

  function publishCleanup(nextPhrases: Phrase[], cleanup: DatasetCleanup, message: string) {
    onDatasetChange(nextPhrases, meta, `${nextPhrases.length.toLocaleString()} live phrases`, cleanup)
    setScan(scanDuplicates(nextPhrases))
    setStatusScope('scan')
    setStatusKind('ok')
    setStatus(message)
  }

  function handleAdd() {
    const rows = parseAddedLines(vietnamese, english, bulk)
    if (rows.length === 0) {
      setStatusScope('add')
      setStatusKind('error')
      setStatus('Enter a Vietnamese phrase and English translation, or paste lines like “xin chào | hello”.')
      return
    }
    const classified = classifyAdditions(phrases, rows)
    setConflicts(classified.conflicts)
    if (classified.fresh.length === 0 && classified.conflicts.length === 0) {
      noteUnchanged(classified.exactSkipped)
      return
    }
    if (classified.fresh.length > 0) {
      const report = appendAddedPhrases(phrases, classified.fresh)
      commit(report.phrases, report.added, report.skipped + classified.exactSkipped, 'add', 'Added words')
    }
    if (classified.fresh.length > 0 || classified.conflicts.length > 0) {
      setVietnamese('')
      setEnglish('')
      setBulk('')
    }
    if (classified.conflicts.length > 0) {
      setStatus('')
    }
  }

  function resolveConflict(conflict: AddConflict, action: 'skip' | 'merge' | 'add') {
    setConflicts((current) => current.filter((item) => item !== conflict))
    if (action === 'skip') {
      setStatusScope('add')
      setStatusKind('warn')
      setStatus('Skipped. The existing entry was left as it is.')
      return
    }
    if (action === 'merge') {
      const keep = preferredPhrase(conflict.existing)
      const next = phrases.map((phrase) => (
        phrase.id === keep.id ? withEnglish(phrase, mergeEnglish(phrase.english, conflict.english)) : phrase
      ))
      commit(next, 0, 0, 'add', 'Merged translation')
      setStatusScope('add')
      setStatus(`Merged “${conflict.english}” into ${keep.vietnamese}.`)
      setVietnamese('')
      setEnglish('')
      return
    }
    const report = appendAddedPhrases(phrases, [{ vietnamese: conflict.vietnamese, english: conflict.english }])
    commit(report.phrases, report.added, report.skipped, 'add', 'Added words')
    setVietnamese('')
    setEnglish('')
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setStatusScope('add')
    setStatus('Reading spreadsheet…')
    try {
      const incoming = await importSpreadsheet(file)
      if (incoming.length === 0) throw new Error('No Vietnamese–English rows were found.')
      const report = mergePhrases(phrases, incoming, importMode, {
        skipExistingVietnamese: importMode === 'merge' && skipExistingVietnamese,
      })
      if (importMode === 'merge' && report.added === 0) {
        noteUnchanged(report.skipped)
        return
      }
      commit(
        report.phrases,
        report.added,
        report.skipped,
        importMode === 'replace' ? 'import-replace' : 'import-merge',
        `${importMode === 'replace' ? 'Replaced from' : 'Merged'} ${file.name}`,
      )
    } catch (error) {
      setStatusScope('add')
      setStatusKind('error')
      setStatus(error instanceof Error ? error.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }

  function runScan() {
    setKeptBoth([])
    const next = scanDuplicates(phrases)
    setScan(next)
    const count = duplicateGroupCount(next)
    setStatusScope('scan')
    setStatusKind(count ? 'warn' : 'ok')
    setStatus(count === 0
      ? 'No duplicate groups found.'
      : `${count} duplicate ${count === 1 ? 'group' : 'groups'} found: ${next.exact.length} exact, ${next.sameVietnamese.length} same Vietnamese word.`)
  }

  function cleanExact() {
    const result = removeExactDuplicates(phrases, stats)
    if (result.removed === 0) {
      setStatusScope('scan')
      setStatusKind('ok')
      setStatus('No exact duplicates to remove.')
      return
    }
    publishCleanup(result.phrases, { stats: result.stats, remap: result.remap }, `Removed ${result.removed} exact ${result.removed === 1 ? 'duplicate' : 'duplicates'}.`)
  }

  function resolveGroup(group: DuplicateScan['sameVietnamese'][number], mode: 'keep-one' | 'merge' | 'keep-both') {
    if (mode === 'keep-both') {
      setKeptBoth((current) => [...current, group.key])
      return
    }
    const result = resolveVietnameseGroup(phrases, stats, group.phrases, mode)
    const keep = preferredPhrase(group.phrases)
    publishCleanup(
      result.phrases,
      { stats: result.stats, remap: result.remap },
      mode === 'merge'
        ? `Merged translations into ${keep.vietnamese}.`
        : `Kept one entry for ${keep.vietnamese}.`,
    )
  }

  const visibleGroups = (scan?.sameVietnamese.filter((group) => !keptBoth.includes(group.key)) ?? [])
    .sort((a, b) => Math.max(...b.phrases.map((phrase) => phrase.id)) - Math.max(...a.phrases.map((phrase) => phrase.id)))

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <aside className="settings-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Dataset and import">
        <div className="sheet-head">
          <h2>Dataset & Import</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dataset panel">×</button>
        </div>

        <section className="sync-card">
          <p className="eyebrow">Baseline / Last Synced: {formatDisplayDate(meta.lastSyncedAt)}</p>
          <h3>{phrases.length.toLocaleString()} entries</h3>
          <p className="muted">Baseline date: {formatDisplayDate(meta.baselineDate)}. Use the last synced date as the cutoff the next time you sort Google Translate by date.</p>
        </section>

        <section>
          <h3>Add word / phrase</h3>
          <label className="stack-label">
            Vietnamese
            <input value={vietnamese} onChange={(event) => setVietnamese(event.target.value)} placeholder="xin chào" />
          </label>
          <label className="stack-label">
            English
            <input value={english} onChange={(event) => setEnglish(event.target.value)} placeholder="hello" />
          </label>
          <label className="stack-label">
            Paste multiple lines
            <textarea
              rows={4}
              value={bulk}
              onChange={(event) => setBulk(event.target.value)}
              placeholder={'cảm ơn | thank you\nxin lỗi | sorry'}
            />
          </label>
          <button type="button" className="primary-btn" onClick={handleAdd}>Add to my dataset</button>
          {status && statusScope === 'add' ? <p className={`status-banner ${statusKind}`} role="status">{status}</p> : null}
          {conflicts.map((conflict) => (
            <div className="status-banner warn" key={`${conflict.vietnamese}||${conflict.english}`}>
              <p><strong className="vi">{conflict.vietnamese}</strong> is already saved with a different English translation.</p>
              <ul className="duplicate-entries">
                {conflict.existing.map((phrase) => (
                  <li key={phrase.id}><span className="vi">{phrase.vietnamese}</span> — {phrase.english}</li>
                ))}
              </ul>
              <p>New translation: {conflict.english}</p>
              <div className="action-row">
                <button type="button" className="secondary-btn" onClick={() => resolveConflict(conflict, 'skip')}>Skip</button>
                <button type="button" className="secondary-btn" onClick={() => resolveConflict(conflict, 'merge')}>Merge translations</button>
                <button type="button" className="secondary-btn" onClick={() => resolveConflict(conflict, 'add')}>Add anyway</button>
              </div>
            </div>
          ))}
        </section>

        <section>
          <h3>Import updated spreadsheet</h3>
          <p className="muted">Default is append and merge. Existing mastery, misses, and bookmarks stay attached to the same Vietnamese–English pairs.</p>
          <label className="check-row">
            <input type="radio" checked={importMode === 'merge'} onChange={() => setImportMode('merge')} />
            Append & merge (deduplicated)
          </label>
          <label className="check-row">
            <input type="radio" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} />
            Replace dataset
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={skipExistingVietnamese}
              disabled={importMode === 'replace'}
              onChange={(event) => setSkipExistingVietnamese(event.target.checked)}
            />
            Skip entries whose Vietnamese word already exists
          </label>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            hidden
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <button type="button" className="secondary-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
            Choose .xlsx or .csv
          </button>
        </section>

        <section>
          <h3>Scan & clean duplicates</h3>
          <p className="muted">Find exact copies and the same Vietnamese word saved with different English wording. Mastery, bookmarks, and misses move onto the entry you keep.</p>
          <button type="button" className="secondary-btn" onClick={runScan}>Scan & Clean Duplicates</button>
          {status && statusScope === 'scan' ? <p className={`status-banner ${statusKind}`} role="status">{status}</p> : null}
          {scan ? (
            <div className="duplicate-scan">
              {scan.exact.length > 0 ? (
                <button type="button" className="primary-btn" onClick={cleanExact}>Remove All Exact Duplicates</button>
              ) : null}
              <div className="duplicate-list">
                {visibleGroups.map((group) => {
                  const keep = preferredPhrase(group.phrases)
                  return (
                    <article className="duplicate-card" key={group.key}>
                      <strong className="vi">{keep.vietnamese}</strong>
                      <ul className="duplicate-entries">
                        {group.phrases.map((phrase) => (
                          <li key={phrase.id}><span className="vi">{phrase.vietnamese}</span> — {phrase.english}</li>
                        ))}
                      </ul>
                      <div className="action-row">
                        <button type="button" className="secondary-btn" onClick={() => resolveGroup(group, 'keep-one')}>Keep one</button>
                        <button type="button" className="secondary-btn" onClick={() => resolveGroup(group, 'merge')}>Merge translations</button>
                        <button type="button" className="secondary-btn" onClick={() => resolveGroup(group, 'keep-both')}>Keep both</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          ) : null}
        </section>

        <section>
          <h3>Export combined dataset</h3>
          <div className="action-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => downloadText('dich-phrases.csv', exportPhrasesCsv(phrases), 'text/csv')}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => downloadText('dich-phrases.json', exportPhrasesJson(phrases), 'application/json')}
            >
              Export JSON
            </button>
          </div>
        </section>

        <section>
          <h3>Sync / import history</h3>
          <ul className="history-list">
            {meta.history.map((entry) => (
              <li key={entry.id}>
                <strong>{formatDisplayDate(entry.date)}</strong>
                <span>{entry.label}</span>
                <span className="muted">{entry.added} added · {entry.skipped} skipped · {entry.total} total</span>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  )
}
