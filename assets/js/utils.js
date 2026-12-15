// Shared helpers (classic script: top-level consts are visible to the other scripts)

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;')

const padNumber = (number) => String(number).padStart(2, '0')

const toDateKey = (date) => `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`

const todayKey = () => toDateKey(new Date())

const currentTimeHHMM = () => {
  const now = new Date()
  return `${padNumber(now.getHours())}:${padNumber(now.getMinutes())}`
}

const parseDateKey = (key) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const addDaysToKey = (baseKey, offsetDays) => {
  const date = parseDateKey(baseKey)
  date.setDate(date.getDate() + offsetDays)
  return toDateKey(date)
}

const addMonthsToKey = (baseKey, offsetMonths) => {
  const date = parseDateKey(baseKey)
  const targetDay = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + offsetMonths)
  const maxDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(targetDay, maxDay))
  return toDateKey(date)
}

const isValidDateKey = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(parseDateKey(key)) === key

const isValidTimeKey = (value) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)

const formatDate = (key, options) => parseDateKey(key).toLocaleDateString(getLocale(), options)

const formatDateTime = (isoString) => {
  if (!isoString) return ''
  const parsed = new Date(isoString)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' })
}

const formatClockSeconds = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${padNumber(minutes)}:${padNumber(seconds)}`
}

const daysBetween = (fromKey, toKey) => Math.round((parseDateKey(toKey) - parseDateKey(fromKey)) / 86400000)

const getLastNDaysKeys = (count) => {
  const today = todayKey()
  return Array.from({ length: count }, (_, idx) => addDaysToKey(today, -(count - 1 - idx)))
}

const displayUserName = (user) => (!user?.name || user.name === 'Student') ? t('defaultUserName') : user.name

const initials = (name) => {
  const result = String(name || '').trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
  return result || t('defaultUserName').charAt(0).toUpperCase()
}

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || t('defaultUserName')

const truncate = (text, maxLength) => text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 }

const priorityLabel = (priority) => {
  if (priority === 'high') return t('priorityHigh')
  if (priority === 'low') return t('priorityLow')
  return t('priorityMedium')
}

const repeatLabel = (repeat) => {
  if (repeat === 'daily') return t('repeatDaily')
  if (repeat === 'weekly') return t('repeatWeekly')
  if (repeat === 'monthly') return t('repeatMonthly')
  return t('repeatNone')
}

const normalizeTagList = (rawTags) => {
  const list = Array.isArray(rawTags)
    ? rawTags
    : String(rawTags || '').split(/[,،\s]+/)
  const seen = new Set()
  const clean = []
  list.forEach((entry) => {
    const tag = String(entry || '').trim().replace(/^#+/, '').slice(0, 28)
    if (!tag) return
    const lower = tag.toLowerCase()
    if (seen.has(lower)) return
    seen.add(lower)
    clean.push(tag)
  })
  return clean.slice(0, 10)
}
