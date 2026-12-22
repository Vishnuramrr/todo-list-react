export const avatars = ['cat', 'fox', 'owl', 'rabbit']
export const fonts = {
  system: "Inter, 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
  humanist: "'Trebuchet MS', 'Segoe UI', sans-serif",
  editorial: "Georgia, 'Times New Roman', serif",
}
export const defaultPreferences = {
  companion: { name: 'Kitty', avatar: 'cat', visible: true, greetings: true, motivation: true, celebrations: true, tone: 'gentle' },
  theme: { mode: 'system', accent: '#7661d8', font: 'editorial', sidebar: 'comfortable', cards: 'soft', backgroundId: null },
  workspace: { displayName: '',language:'en' },
  savedThemes: [],
}
const oneOf = (value, choices, field) => {
  if (!choices.includes(value)) throw new Error(`Choose a valid ${field}.`)
  return value
}
const cleanName = (value, max, label, allowEmpty = false) => {
  if (typeof value !== 'string' || value.trim().length > max || (!allowEmpty && !value.trim())) throw new Error(`${label} must contain ${allowEmpty ? '0' : '1'}–${max} characters.`)
  return value.trim()
}
export function validateTheme(input) {
  const theme = { ...defaultPreferences.theme, ...input }
  if (typeof theme.accent !== 'string' || !/^#[\da-f]{6}$/i.test(theme.accent)) throw new Error('Use a six-digit hex accent color, such as #7661d8.')
  if (theme.backgroundId !== null && (typeof theme.backgroundId !== 'string' || !/^[\w-]{1,80}$/.test(theme.backgroundId))) throw new Error('Choose a valid saved background.')
  return { mode: oneOf(theme.mode, ['light', 'dark', 'system'], 'theme mode'), accent: theme.accent.toLowerCase(),
    font: oneOf(theme.font, Object.keys(fonts), 'font'), sidebar: oneOf(theme.sidebar, ['comfortable', 'compact'], 'sidebar spacing'),
    cards: oneOf(theme.cards, ['soft', 'outlined', 'flat'], 'card appearance'), backgroundId: theme.backgroundId }
}
export function validatePreferences(input) {
  const companion = { ...defaultPreferences.companion, ...input.companion }
  for (const flag of ['visible', 'greetings', 'motivation', 'celebrations']) if (typeof companion[flag] !== 'boolean') throw new Error('Companion options must be on or off.')
  if (!Array.isArray(input.savedThemes || []) || (input.savedThemes || []).length > 10) throw new Error('You can save up to 10 personal themes.')
  const savedThemes = (input.savedThemes || []).map((item) => {
    if (typeof item.id !== 'string' || !/^[\w-]{1,80}$/.test(item.id)) throw new Error('Invalid saved theme identity.')
    return { id: item.id, name: cleanName(item.name, 40, 'Theme name'), theme: validateTheme(item.theme) }
  })
  if (new Set(savedThemes.map((item) => item.id)).size !== savedThemes.length) throw new Error('Saved theme identities must be unique.')
  return { companion: { name: cleanName(companion.name, 30, 'Companion name'), avatar: oneOf(companion.avatar, avatars, 'avatar'),
    tone: oneOf(companion.tone, ['gentle', 'upbeat', 'focused'], 'encouragement style'),
    ...Object.fromEntries(['visible', 'greetings', 'motivation', 'celebrations'].map((flag) => [flag, companion[flag]])) },
    theme: validateTheme(input.theme), workspace: { displayName: cleanName(input.workspace?.displayName ?? '', 60, 'Display name', true),language:oneOf(input.workspace?.language??'en',['en','hi'],'language') }, savedThemes }
}

const rgb = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16))
const hex = (channels) => `#${channels.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`
const mix = (a, b, ratio) => hex(rgb(a).map((value, index) => value * (1 - ratio) + rgb(b)[index] * ratio))
export function luminance(color) {
  const channels = rgb(color).map((value) => { const x = value / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 })
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
}
export function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
export function themeStyle(theme, dark) {
  const surface = dark ? '#111d34' : '#ffffff'
  const textSurfaces = dark ? [surface, '#182844', '#1c1d22'] : [surface]
  let textAccent = theme.accent
  for (let step = 1; textSurfaces.some(background => contrast(textAccent, background) < 4.5) && step <= 20; step++) textAccent = mix(theme.accent, dark ? '#ffffff' : '#000000', step / 20)
  return { '--accent': textAccent, '--accent-strong': textAccent, '--accent-fill': theme.accent,
    '--accent-on': contrast(theme.accent, '#ffffff') >= contrast(theme.accent, '#151619') ? '#ffffff' : '#151619',
    '--accent-soft': mix(theme.accent, surface, dark ? .82 : .90), '--font-sans': fonts.editorial,
    '--shadow': theme.cards === 'soft' ? (dark ? '0 4px 20px #0002' : '0 4px 20px #27304b09') : 'none',
    '--radius': theme.cards === 'flat' ? '6px' : '14px' }
}

const motivations = {
  gentle: ['Small steps count. Make room for one meaningful thing.', 'You can begin again at any point in the day.', 'Your pace is allowed to be your own.', 'A little care today becomes progress over time.'],
  upbeat: ['One small win can change the whole day. Go find yours!', 'You have a fresh chance to make something happen.', 'Momentum starts with one good next step.', 'Celebrate the progress you can see today!'],
  focused: ['Choose one priority. Give it your full attention.', 'Define the next action, then begin.', 'Protect a little time for the work that matters.', 'Finish one thing before opening another.'],
}
export function companionMessage(companion, date = new Date(), name = '') {
  const hour = date.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
  return { greeting: `${greeting}${name ? `, ${name.split(' ')[0]}` : ''}.`, motivation: motivations[companion.tone][day % motivations[companion.tone].length] }
}
export function completionMessage(companion, title) {
  const lead = { gentle: 'A little progress, beautifully done.', upbeat: 'Another win. You did it!', focused: 'Task complete. Take a breath before the next step.' }
  return `${lead[companion.tone]} “${title}” is complete.`
}
