export default function CompanionAvatar({ avatar = 'cat', size = 80 }) {
  const faces = {
    cat: <><path d="M22 37 19 14 38 26M58 26 77 14 74 38" /><ellipse cx="48" cy="49" rx="29" ry="25" /><path d="m20 48-10-3m10 10-10 3m66-10 10-3m-10 10 10 3" /></>,
    fox: <><path d="m18 14 25 14h10l25-14-4 42-26 23-26-23Z" /><path d="m23 43 25 20 25-20M40 63h16" /></>,
    owl: <><path d="m21 18 17 9h20l17-9v40c0 29-54 29-54 0Z" /><circle cx="36" cy="44" r="14" /><circle cx="60" cy="44" r="14" /><path d="m43 59 5 7 5-7M29 67l5 5m28-5-5 5" /></>,
    rabbit: <><ellipse cx="34" cy="25" rx="9" ry="21" /><ellipse cx="62" cy="25" rx="9" ry="21" /><ellipse cx="48" cy="58" rx="29" ry="24" /><path d="M34 14v17m28-17v17" /></>,
  }
  const kind = Object.hasOwn(faces, avatar) ? avatar : 'cat'
  const palette = {
    cat: { halo: '#fff0d8', coat: '#ffc66b', detail: '#f49d82', sparkle: '#e6a431' },
    fox: { halo: '#ffeddf', coat: '#f49b5b', detail: '#f1867b', sparkle: '#df7c39' },
    owl: { halo: '#e1f5f0', coat: '#79cbbb', detail: '#efa7aa', sparkle: '#369786' },
    rabbit: { halo: '#f6e9fc', coat: '#d7b4ee', detail: '#f2a4c5', sparkle: '#a478c6' },
  }[kind]
  const y = kind === 'rabbit' ? 56 : kind === 'owl' ? 44 : 45
  return <svg className="ms-companion-avatar" data-avatar={kind} width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
    <circle cx="48" cy="48" r="47" fill={palette.halo} />
    <path d="m82 15 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill={palette.sparkle} />
    <circle cx="10" cy="72" r="3" fill={palette.detail} />
    <g stroke="#55415f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill={palette.coat}>{faces[kind]}</g>
    {kind === 'cat' && <><path d="m23 23 3 12 8-6m36-6-3 12-8-6" fill={palette.detail} /><ellipse cx="48" cy="61" rx="13" ry="10" fill="#fff8ed" /></>}
    {kind === 'fox' && <path d="m25 47 23 17 23-17-4 13-19 15-19-15Z" fill="#fff8ed" />}
    {kind === 'owl' && <g fill="#fff8ed"><circle cx="36" cy="44" r="12" /><circle cx="60" cy="44" r="12" /><path d="m43 59 5 7 5-7Z" fill="#f4b44c" /></g>}
    {kind === 'rabbit' && <g stroke={palette.detail} strokeWidth="5" strokeLinecap="round"><path d="M34 14v17m28-17v17" /></g>}
    <g fill={palette.detail}><ellipse cx="28" cy={y + 9} rx="5" ry="3" /><ellipse cx="68" cy={y + 9} rx="5" ry="3" /></g>
    <g fill="#44324f"><circle cx="36" cy={y} r="2.8" /><circle cx="60" cy={y} r="2.8" /></g>
    {kind !== 'owl' && <path d={`m44 ${y + 9} 4 3 4-3m-4 3v4m0 0c-3 3-6 1-6-1m6 1c3 3 6 1 6-1`} fill="none" stroke="#55415f" strokeWidth="2" strokeLinecap="round" />}
  </svg>
}
