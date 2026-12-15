// JSON backup download/upload & Real-Time Firebase Live Sync (EventSource SSE + REST + Offline Queue)

const DEFAULT_FIREBASE_DB_URL = 'https://study-flow-3c2ae-default-rtdb.firebaseio.com'
const FIREBASE_CONFIG_KEY = 'studyflow-firebase-config'
const IMPORT_MODE_KEY = 'studyflow-import-mode'
const CURRENT_DEVICE_ID = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

const FIREBASE_RULES_SNIPPET = `{
  "rules": {
    "rooms": {
      "$roomId": {
        ".read": "$roomId.length === 64",
        ".write": "$roomId.length === 64"
      }
    }
  }
}`

const createDefaultFirebaseConfig = () => ({
  dbUrl: DEFAULT_FIREBASE_DB_URL,
  syncCode: '',
  roomId: '',
  lastSyncedAt: '',
  pendingPush: false
})

const normalizeDbUrl = (url) => String(url || DEFAULT_FIREBASE_DB_URL).trim().replace(/\/+$/, '')

const loadFirebaseConfig = () => {
  try {
    const raw = localStorage.getItem(FIREBASE_CONFIG_KEY)
    if (!raw) return createDefaultFirebaseConfig()
    const parsed = JSON.parse(raw)
    return {
      ...createDefaultFirebaseConfig(),
      ...parsed,
      dbUrl: normalizeDbUrl(parsed.dbUrl || DEFAULT_FIREBASE_DB_URL)
    }
  } catch (_) {
    return createDefaultFirebaseConfig()
  }
}

const saveFirebaseConfig = (partial) => {
  const updated = { ...loadFirebaseConfig(), ...partial }
  updated.dbUrl = normalizeDbUrl(updated.dbUrl)
  localStorage.setItem(FIREBASE_CONFIG_KEY, JSON.stringify(updated))
  return updated
}

const clearFirebaseConfig = () => {
  closeFirebaseStream()
  localStorage.removeItem(FIREBASE_CONFIG_KEY)
  setSyncStatus('disconnected', '')
}

const getPreferredImportMode = () => localStorage.getItem(IMPORT_MODE_KEY) === 'replace' ? 'replace' : 'merge'

const setPreferredImportMode = (mode) => {
  const normalized = mode === 'replace' ? 'replace' : 'merge'
  try { localStorage.setItem(IMPORT_MODE_KEY, normalized) } catch (_) {}
  return normalized
}

/* ---------- JSON File Export & Import ---------- */

const downloadJsonBackup = () => {
  const payload = exportBackupPayload()
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `studyflow-backup-${todayKey()}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const readJsonBackupFile = async (file, mode) => {
  const text = await file.text()
  const parsed = JSON.parse(text)
  return importBackupPayload(parsed, mode)
}

/* ---------- Live Sync Status & Listeners ---------- */

const firebaseLiveState = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'live' | 'syncing' | 'offline' | 'rules_blocked' | 'error'
  detail: ''
}

let statusChangeCallback = null
let remoteDataAppliedCallback = null
let activeEventSource = null
let pushDebounceTimer = null
let reconnectTimer = null
let isApplyingRemote = false

const onFirebaseStatusChange = (callback) => {
  statusChangeCallback = callback
}

const onFirebaseRemoteData = (callback) => {
  remoteDataAppliedCallback = callback
}

const setSyncStatus = (status, detail = '') => {
  firebaseLiveState.status = status
  firebaseLiveState.detail = detail
  if (statusChangeCallback) statusChangeCallback(firebaseLiveState)
}

const getRoomEndpoint = (config) => `${normalizeDbUrl(config.dbUrl)}/rooms/${config.roomId}.json`

const deriveRoomId = async (syncCode) => sha256Hex(`studyflow-room-v2:${syncCode.trim()}`)

/* ---------- Push & Pull Operations ---------- */

const buildCloudEnvelope = () => {
  const updatedAt = getDbUpdatedAt() || nowIso()
  return {
    version: 2,
    app: 'studyflow',
    deviceId: CURRENT_DEVICE_ID,
    updatedAt,
    exportedAt: updatedAt,
    data: exportBackupPayload().data
  }
}

const applyRemoteEnvelope = (envelope) => {
  if (!envelope || typeof envelope !== 'object' || !envelope.data) return false
  const remoteUpdatedAt = envelope.updatedAt || envelope.exportedAt || ''
  const localUpdatedAt = getDbUpdatedAt()

  if (envelope.deviceId === CURRENT_DEVICE_ID) return false
  if (localUpdatedAt && remoteUpdatedAt && remoteUpdatedAt <= localUpdatedAt && hasAnyWorkspaceItems()) {
    return false
  }

  isApplyingRemote = true
  try {
    const result = importBackupPayload(envelope, 'replace', {
      silent: true,
      remoteUpdatedAt: remoteUpdatedAt || nowIso()
    })
    if (!result.ok) return false
    saveFirebaseConfig({ lastSyncedAt: nowIso(), pendingPush: false })
    if (remoteDataAppliedCallback) remoteDataAppliedCallback(result)
    return true
  } finally {
    isApplyingRemote = false
  }
}

const pushToFirebaseNow = async () => {
  const config = loadFirebaseConfig()
  if (!config.roomId || !config.syncCode) return false
  if (!navigator.onLine) {
    saveFirebaseConfig({ pendingPush: true })
    setSyncStatus('offline')
    return false
  }

  setSyncStatus('syncing')
  try {
    const response = await fetch(getRoomEndpoint(config), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildCloudEnvelope())
    })
    if (response.status === 401 || response.status === 403) {
      setSyncStatus('rules_blocked')
      return false
    }
    if (!response.ok) {
      setSyncStatus('error', `HTTP ${response.status}`)
      return false
    }
    saveFirebaseConfig({ lastSyncedAt: nowIso(), pendingPush: false })
    setSyncStatus('live')
    return true
  } catch (err) {
    saveFirebaseConfig({ pendingPush: true })
    setSyncStatus(navigator.onLine ? 'error' : 'offline', err?.message || '')
    return false
  }
}

/* ---------- Live Server-Sent Events (EventSource) Stream ---------- */

const closeFirebaseStream = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (activeEventSource) {
    try { activeEventSource.close() } catch (_) {}
    activeEventSource = null
  }
}

const openFirebaseStream = (config) => {
  closeFirebaseStream()
  if (!config.roomId || typeof EventSource === 'undefined') return

  try {
    const es = new EventSource(getRoomEndpoint(config))
    activeEventSource = es

    es.addEventListener('open', () => {
      setSyncStatus('live')
    })

    es.addEventListener('put', (event) => {
      try {
        const packet = JSON.parse(event.data)
        if (!packet) return
        if (packet.path === '/' && packet.data) {
          applyRemoteEnvelope(packet.data)
        } else if (packet.path && packet.path !== '/') {
          // Sub-path update: pull full snapshot cleanly
          pullFromFirebaseOnce()
        }
        setSyncStatus('live')
      } catch (_) {}
    })

    es.addEventListener('auth_revoked', () => {
      setSyncStatus('rules_blocked')
      closeFirebaseStream()
    })

    es.addEventListener('cancel', () => {
      setSyncStatus('rules_blocked')
      closeFirebaseStream()
    })

    es.onerror = () => {
      if (!navigator.onLine) {
        setSyncStatus('offline')
        return
      }
      // Schedule gentle reconnect & state verification
      closeFirebaseStream()
      reconnectTimer = setTimeout(() => {
        const latest = loadFirebaseConfig()
        if (latest.roomId) startFirebaseLiveSync()
      }, 4000)
    }
  } catch (_) {}
}

const pullFromFirebaseOnce = async () => {
  const config = loadFirebaseConfig()
  if (!config.roomId) return { ok: false, reason: 'not_configured' }
  const response = await fetch(getRoomEndpoint(config), { cache: 'no-store' })
  if (response.status === 401 || response.status === 403) {
    setSyncStatus('rules_blocked')
    return { ok: false, reason: 'rules_blocked' }
  }
  if (!response.ok) {
    setSyncStatus('error', `HTTP ${response.status}`)
    return { ok: false, reason: `HTTP ${response.status}` }
  }
  const remote = await response.json()
  return { ok: true, remote }
}

const startFirebaseLiveSync = async () => {
  const config = loadFirebaseConfig()
  if (!config.syncCode || !config.roomId) {
    setSyncStatus('disconnected')
    return { ok: false, reason: 'not_configured' }
  }
  if (!navigator.onLine) {
    setSyncStatus('offline')
    return { ok: false, reason: 'offline' }
  }

  setSyncStatus('connecting')
  try {
    const check = await pullFromFirebaseOnce()
    if (!check.ok) return check

    const remote = check.remote
    if (!remote) {
      await pushToFirebaseNow()
    } else {
      const remoteTime = remote.updatedAt || remote.exportedAt || ''
      const localTime = getDbUpdatedAt()
      if (!hasAnyWorkspaceItems() || (remoteTime && (!localTime || remoteTime > localTime))) {
        applyRemoteEnvelope(remote)
      } else if (config.pendingPush || (localTime && remoteTime && localTime > remoteTime)) {
        await pushToFirebaseNow()
      } else {
        saveFirebaseConfig({ lastSyncedAt: nowIso() })
      }
    }

    setSyncStatus('live')
    openFirebaseStream(loadFirebaseConfig())
    return { ok: true }
  } catch (err) {
    setSyncStatus(navigator.onLine ? 'error' : 'offline', err?.message || '')
    return { ok: false, reason: err?.message || 'network_error' }
  }
}

const connectFirebaseWithCode = async ({ syncCode, dbUrl }) => {
  const cleanCode = String(syncCode || '').trim()
  if (cleanCode.length < 4) return { ok: false, reason: 'short_code' }
  const roomId = await deriveRoomId(cleanCode)
  saveFirebaseConfig({
    dbUrl: normalizeDbUrl(dbUrl || DEFAULT_FIREBASE_DB_URL),
    syncCode: cleanCode,
    roomId,
    pendingPush: false
  })
  return startFirebaseLiveSync()
}

/* ---------- Instant Pairing Link Helper ---------- */

const createPairingLink = () => {
  const config = loadFirebaseConfig()
  if (!config.syncCode) return ''
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
    c: config.syncCode,
    u: config.dbUrl
  }))))
  const baseUrl = location.href.split('#')[0]
  return `${baseUrl}#/data?pair=${encodeURIComponent(payload)}`
}

const decodePairingParam = (encoded) => {
  try {
    const json = decodeURIComponent(escape(atob(encoded)))
    const parsed = JSON.parse(json)
    if (!parsed?.c || typeof parsed.c !== 'string') return null
    return { syncCode: parsed.c, dbUrl: parsed.u || DEFAULT_FIREBASE_DB_URL }
  } catch (_) {
    return null
  }
}

/* ---------- Automatic Push on Any Local Edit ---------- */

const scheduleRealtimePush = () => {
  if (isApplyingRemote) return
  const config = loadFirebaseConfig()
  if (!config.roomId || !config.syncCode) return
  if (pushDebounceTimer) clearTimeout(pushDebounceTimer)
  pushDebounceTimer = setTimeout(() => {
    pushToFirebaseNow()
  }, 220)
}

onDbSaved(scheduleRealtimePush)

window.addEventListener('online', () => {
  const config = loadFirebaseConfig()
  if (config.roomId) startFirebaseLiveSync()
})

window.addEventListener('offline', () => {
  const config = loadFirebaseConfig()
  if (config.roomId) setSyncStatus('offline')
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const config = loadFirebaseConfig()
    if (config.roomId && (!activeEventSource || firebaseLiveState.status !== 'live')) {
      startFirebaseLiveSync()
    }
  }
})
