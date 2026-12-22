// Decorative artwork only; no example tasks, dates or activity are represented.
export default function WidgetEmptyState({ kind, title, description, children }) {
  return <div className={`ms-widget-empty ms-panel-empty ${kind}`}>
    <svg className="ms-empty-art" viewBox="0 0 160 128" aria-hidden="true">
      <ellipse cx="80" cy="111" rx="55" ry="8" fill="var(--panel-color)" opacity=".09" />
      <circle cx="80" cy="62" r="48" fill="var(--panel-soft)" />
      <circle cx="25" cy="32" r="4" fill="var(--panel-color)" opacity=".35" />
      <path d="m130 47 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z" fill="var(--panel-color)" opacity=".6" />
      {kind === 'today' ? <>
        <rect x="44" y="28" width="73" height="78" rx="12" fill="var(--surface)" stroke="var(--panel-color)" strokeWidth="2" transform="rotate(-8 80 67)" />
        <rect x="61" y="22" width="34" height="13" rx="6" fill="var(--panel-color)" />
        <circle cx="80" cy="65" r="19" fill="var(--panel-soft)" />
        <path d="m70 64 7 7 14-15" fill="none" stroke="var(--panel-color)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M65 94h30" stroke="var(--panel-color)" opacity=".3" strokeWidth="4" strokeLinecap="round" />
      </> : kind === 'upcoming' ? <>
        <rect x="42" y="30" width="78" height="76" rx="13" fill="var(--surface)" stroke="var(--panel-color)" strokeWidth="2" />
        <path d="M43 53h76" stroke="var(--panel-color)" strokeWidth="2" />
        <path d="M61 23v17m40-17v17" stroke="var(--panel-color)" strokeWidth="5" strokeLinecap="round" />
        <circle cx="81" cy="76" r="13" fill="var(--panel-soft)" />
        <path d="M81 67v9l6 4" stroke="var(--panel-color)" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="113" cy="100" r="13" fill="var(--panel-color)" />
        <path d="m108 100 4 4 7-8" fill="none" stroke="var(--surface)" strokeWidth="2.5" strokeLinecap="round" />
      </> : <>
        <path d="M51 41v45c0 11 11 18 25 18h25" stroke="var(--panel-color)" opacity=".3" strokeWidth="3" strokeDasharray="5 6" fill="none" />
        <rect x="60" y="30" width="64" height="38" rx="13" fill="var(--surface)" stroke="var(--panel-color)" strokeWidth="2" />
        <path d="m71 44 6 6 11-12M96 43h16m-16 10h10" fill="none" stroke="var(--panel-color)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="50" cy="43" r="14" fill="var(--panel-color)" />
        <path d="M50 36v14m-7-7h14" stroke="var(--surface)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="105" cy="99" r="15" fill="var(--surface)" stroke="var(--panel-color)" strokeWidth="2" />
        <path d="m99 99 4 4 9-10" stroke="var(--panel-color)" strokeWidth="3" fill="none" strokeLinecap="round" />
      </>}
    </svg>
    <div className="ms-empty-copy"><h3>{title}</h3><p>{description}</p>{children}</div>
  </div>
}
