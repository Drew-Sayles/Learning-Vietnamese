interface HeaderBarProps {
  title: string
  subtitle?: string
  onSettings?: () => void
  onBack?: () => void
  backLabel?: string
}

export function HeaderBar({ title, subtitle, onSettings, onBack, backLabel = 'Back' }: HeaderBarProps) {
  return (
    <header className="header-bar">
      <div className="header-side">
        {onBack ? (
          <button type="button" className="icon-btn" onClick={onBack} aria-label={backLabel}>
            ←
          </button>
        ) : (
          <div className="brand-mark" aria-hidden="true">
            D
          </div>
        )}
      </div>
      <div className="header-copy">
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <div className="header-side header-side-end">
        {onSettings ? (
          <button type="button" className="icon-btn" onClick={onSettings} aria-label="Open settings">
            ⚙
          </button>
        ) : null}
      </div>
    </header>
  )
}
