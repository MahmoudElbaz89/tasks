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

const parseDateKey = (key) => {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const isValidDateKey = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(parseDateKey(key)) === key

const formatDate = (key, options) => parseDateKey(key).toLocaleDateString('en-US', options)

const daysBetween = (fromKey, toKey) => Math.round((parseDateKey(toKey) - parseDateKey(fromKey)) / 86400000)

const initials = (name) => {
  const result = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
  return result || 'S'
}

const firstName = (name) => name.trim().split(/\s+/)[0] || 'Student'

const truncate = (text, maxLength) => text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text

const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High' }
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 }

const priorityLabel = (priority) => PRIORITY_LABELS[priority] || 'Medium'
