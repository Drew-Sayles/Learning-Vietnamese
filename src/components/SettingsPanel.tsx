import { useRef, useState } from 'react'
import type { QuizSettings } from '../types'

interface SettingsPanelProps {
  open: boolean
  settings: QuizSettings
  onClose: () => void
  onChange: (settings: QuizSettings) => void
  onResetProgress: () => void
  onExportBackup: () => void
  onRestoreBackup: (file: File) => Promise<void>
}

export function SettingsPanel({
  open,
  settings,
  onClose,
  onChange,
  onResetProgress,
  onExportBackup,
  onRestoreBackup,
}: SettingsPanelProps) {
  const backupRef = useRef<HTMLInputElement>(null)
  const [backupStatus, setBackupStatus] = useState('')
  if (!open) return null

  const update = <K extends keyof QuizSettings>(key: K, value: QuizSettings[K]) => {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <aside className="settings-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Settings">
        <div className="sheet-head">
          <h2>Settings</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">×</button>
        </div>

        <section>
          <h3>Practice options</h3>
          <label className="stack-label">
            Context
            <select
              value={settings.contextMode}
              onChange={(event) => update('contextMode', event.target.value as QuizSettings['contextMode'])}
            >
              <option value="on-demand">On-demand button</option>
              <option value="auto-sentence">Auto-show sentence</option>
              <option value="auto-paragraph">Auto-show paragraph</option>
              <option value="off">Off</option>
            </select>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={settings.audioEnabled} onChange={(event) => update('audioEnabled', event.target.checked)} />
            Vietnamese audio
          </label>
          <label className="check-row">
            <input type="checkbox" checked={settings.autoPlayAudio} onChange={(event) => update('autoPlayAudio', event.target.checked)} />
            Auto-play audio
          </label>
          <label className="check-row">
            <input type="checkbox" checked={settings.hintsEnabled} onChange={(event) => update('hintsEnabled', event.target.checked)} />
            Hints
          </label>
        </section>

        <section>
          <h3>Optional AI context & Whisper</h3>
          <p className="muted">
            The key stays in this browser’s localStorage. Dataset examples and templates still work with no key. An OpenAI key also enables Whisper (`vi`) if speech recognition is unavailable.
          </p>
          <label className="stack-label">
            Provider
            <select
              value={settings.aiProvider}
              onChange={(event) => update('aiProvider', event.target.value as QuizSettings['aiProvider'])}
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Gemini</option>
              <option value="compatible">Compatible endpoint</option>
            </select>
          </label>
          <label className="stack-label">
            API key
            <input
              type="password"
              autoComplete="off"
              value={settings.aiApiKey}
              onChange={(event) => update('aiApiKey', event.target.value)}
              placeholder="Stored only on this device"
            />
          </label>
          <label className="stack-label">
            Model (optional)
            <input
              type="text"
              value={settings.aiModel}
              onChange={(event) => update('aiModel', event.target.value)}
              placeholder="Leave blank for a sensible default"
            />
          </label>
          <label className="stack-label">
            Custom endpoint (optional)
            <input
              type="url"
              value={settings.aiEndpoint}
              onChange={(event) => update('aiEndpoint', event.target.value)}
              placeholder="https://api.openai.com/v1"
            />
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={settings.preferAiContext}
              onChange={(event) => update('preferAiContext', event.target.checked)}
            />
            Prefer AI context when a key is saved
          </label>
        </section>

        <section>
          <h3>Study backup</h3>
          <p className="muted">Export every quiz, sprint, test history entry, pronunciation note, and added word. Restore it on your iPhone or desktop.</p>
          <div className="action-row">
            <button type="button" className="secondary-btn" onClick={onExportBackup}>Export backup JSON</button>
            <button type="button" className="secondary-btn" onClick={() => backupRef.current?.click()}>Restore backup</button>
          </div>
          <input
            ref={backupRef}
            hidden
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              void onRestoreBackup(file).then(() => setBackupStatus('Backup restored.')).catch((error: unknown) => {
                setBackupStatus(error instanceof Error ? error.message : 'Could not restore that backup.')
              })
            }}
          />
          {backupStatus ? <p className="muted">{backupStatus}</p> : null}
        </section>

        <section>
          <h3>Progress</h3>
          <button
            type="button"
            className="danger-btn"
            onClick={() => {
              if (window.confirm('Reset mastery stats, bookmarks, streaks, and session history?')) {
                onResetProgress()
              }
            }}
          >
            Reset progress
          </button>
        </section>
      </aside>
    </div>
  )
}
