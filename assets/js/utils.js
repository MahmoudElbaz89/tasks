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

const getAwakeDurationParts = (wakeTimeHHMM) => {
  if (!isValidTimeKey(wakeTimeHHMM)) return null
  const [wakeHour, wakeMin] = wakeTimeHHMM.split(':').map(Number)
  const now = new Date()
  const diffMin = Math.max(0, (now.getHours() * 60 + now.getMinutes()) - (wakeHour * 60 + wakeMin))
  return { hours: Math.floor(diffMin / 60), minutes: diffMin % 60 }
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

/* ---------- Portable SHA-256 (works on HTTPS, HTTP, and local file:/// WebViews) ---------- */

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]

const rotr32 = (value, bits) => (value >>> bits) | (value << (32 - bits))

const pureSha256Hex = (input) => {
  const bytes = [...new TextEncoder().encode(input)]
  const bitLen = bytes.length * 8
  bytes.push(0x80)
  while ((bytes.length % 64) !== 56) bytes.push(0)
  const highBits = Math.floor(bitLen / 0x100000000)
  const lowBits = bitLen >>> 0
  bytes.push((highBits >>> 24) & 0xff, (highBits >>> 16) & 0xff, (highBits >>> 8) & 0xff, highBits & 0xff)
  bytes.push((lowBits >>> 24) & 0xff, (lowBits >>> 16) & 0xff, (lowBits >>> 8) & 0xff, lowBits & 0xff)

  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
  const w = new Array(64)

  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      const j = offset + i * 4
      w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0
      hh = g; g = f; f = e; e = (d + temp1) >>> 0
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0
  }

  return h.map((word) => word.toString(16).padStart(8, '0')).join('')
}

const sha256Hex = async (text) => {
  if (window.crypto?.subtle) {
    try {
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
    } catch (_) {}
  }
  return pureSha256Hex(text)
}
