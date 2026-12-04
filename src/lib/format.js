const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const short = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })
const long = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

export const uid = () => Math.random().toString(36).slice(2, 8)
export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
export const formatTime = (d) => time.format(new Date(d))
export const formatFull = (d) => new Date(d).toLocaleString('fr-FR')

export function formatListTime(d) {
  const date = new Date(d), now = new Date()
  if (sameDay(date, now)) return time.format(date)
  return (now - date) / 864e5 < 7 ? weekday.format(date) : short.format(date)
}

export function formatDay(d) {
  const date = new Date(d), now = new Date()
  if (sameDay(date, now)) return "Aujourd'hui"
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return 'Hier'
  return long.format(date)
}

export const normalize = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function formatDuration(ms = 0) {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function formatLastSeen(d) {
  if (!d) return ''
  const date = new Date(d), now = new Date()
  const mins = Math.round((now - date) / 60000)
  if (mins < 1) return "Vu(e) à l'instant"
  if (mins < 60) return `Vu(e) il y a ${mins} min`
  if (sameDay(date, now)) return `Vu(e) à ${formatTime(date)}`
  const y = new Date(now); y.setDate(now.getDate() - 1)
  if (sameDay(date, y)) return `Vu(e) hier à ${formatTime(date)}`
  return `Vu(e) le ${short.format(date)}`
}
