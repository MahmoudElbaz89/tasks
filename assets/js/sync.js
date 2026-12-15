// Database-First Real-Time Firebase Sync (Official WebSocket SDK + 4s Heartbeat + Offline Queue)
// Immune to device clock skew, empty-array stripping, and mobile keyboard auto-capitalization.

const DEFAULT_FIREBASE_DB_URL = 'https://study-flow-3c2ae-default-rtdb.firebaseio.com'
// Shared database room: every visitor auto-connects to this room so data always comes from Firebase.
const SHARED_ROOM_ID = 'c9e2af051666bbebbb36a3d6d02e023e7564fba31f8ba40246737fd0b52d245a'
const PUBLIC_WEB_APP_URL = 'https://mahmoudelbaz89.github.io/tasks/'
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

const normalizeSyncCode = (code) => String(code || '').trim().replace(/\s+/g, ' ').toLowerCase()

const normalizeDbUrl = (url) => String(url || DEFAULT_FIREBASE_DB_URL).trim().replace(/\/+$/, '')

const createDefaultFirebaseConfig = () => ({
  dbUrl: DEFAULT_FIREBASE_DB_URL,
  syncCode: SHARED_ROOM_ID,
  roomId: SHARED_ROOM_ID,
  lastChangeId: '',
  lastSyncedAt: '',
  pendingPush: false
})

const loadFirebaseConfig = () => {
  try {
    const raw = localStorage.getItem(FIREBASE_CONFIG_KEY)
    if (!raw) return createDefaultFirebaseConfig()
    const parsed = JSON.parse(raw)
    return {
      ...createDefaultFirebaseConfig(),
      ...parsed,
      syncCode: normalizeSyncCode(parsed.syncCode),
      dbUrl: normalizeDbUrl(parsed.dbUrl || DEFAULT_FIREBASE_DB_URL)
    }
  } catch (_) {
    return createDefaultFirebaseConfig()
  }
}

const saveFirebaseConfig = (partial) => {
  const current = loadFirebaseConfig()
  const updated = { ...current, ...partial }
  updated.syncCode = normalizeSyncCode(updated.syncCode)
  updated.dbUrl = normalizeDbUrl(updated.dbUrl)
  localStorage.setItem(FIREBASE_CONFIG_KEY, JSON.stringify(updated))
  return updated
}

const getShortRoomTag = () => {
  const roomId = loadFirebaseConfig().roomId || ''
  return roomId.length >= 4 ? `#${roomId.slice(0, 4).toUpperCase()}` : ''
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

/* ---------- Live Sync Status & Watchers ---------- */

const firebaseLiveState = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'live' | 'syncing' | 'offline' | 'rules_blocked' | 'error'
  detail: ''
}

let statusChangeCallback = null
let remoteDataAppliedCallback = null
let activeRealtimeUnsub = null
let activeEventSource = null
let heartbeatTimer = null
let pushDebounceTimer = null
let isApplyingRemote = false
let isPushingNow = false
const ownChangeIds = new Set()

// Where the data on screen currently comes from: 'firebase' (loaded/confirmed from DB) or 'local' (offline cache only)
let lastDataSource = 'local'
let lastDbLoadAt = ''

const markDataFromFirebase = () => {
  lastDataSource = 'firebase'
  lastDbLoadAt = nowIso()
}

const getDataSourceInfo = () => ({ source: lastDataSource, loadedAt: lastDbLoadAt })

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
const getChangeIdEndpoint = (config) => `${normalizeDbUrl(config.dbUrl)}/rooms/${config.roomId}/changeId.json`

const deriveRoomId = async (syncCode) => {
  const clean = normalizeSyncCode(syncCode)
  if (/^[0-9a-f]{64}$/.test(clean)) return clean
  return sha256Hex(`studyflow-room-v2:${clean}`)
}

const generateChangeId = () => `chg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`

/* ---------- Applying Database State (Zero Wall-Clock Rejections!) ---------- */

const buildCloudEnvelope = (changeId) => {
  const backup = exportBackupPayload()
  return {
    version: 2,
    app: 'studyflow',
    changeId,
    deviceId: CURRENT_DEVICE_ID,
    updatedAt: nowIso(),
    payloadJson: JSON.stringify(backup)
  }
}

const applyRemoteEnvelope = (envelope, { force = false, mode = 'replace' } = {}) => {
  if (!envelope || typeof envelope !== 'object') return false
  const remoteChangeId = envelope.changeId || ''

  if (!force) {
    if (remoteChangeId && ownChangeIds.has(remoteChangeId)) return false
    if (!remoteChangeId && envelope.deviceId === CURRENT_DEVICE_ID) return false
    const lastApplied = loadFirebaseConfig().lastChangeId
    if (remoteChangeId && remoteChangeId === lastApplied) return false
  }

  isApplyingRemote = true
  try {
    const result = importBackupPayload(envelope, mode, {
      silent: true,
      remoteUpdatedAt: envelope.updatedAt || nowIso()
    })
    if (!result.ok) return false
    markDataFromFirebase()
    saveFirebaseConfig({
      lastChangeId: remoteChangeId || generateChangeId(),
      lastSyncedAt: nowIso(),
      pendingPush: false
    })
    if (remoteDataAppliedCallback) remoteDataAppliedCallback(result)
    return true
  } finally {
    isApplyingRemote = false
  }
}

/* ---------- Push & Pull via REST + WebSocket ---------- */

const pushToFirebaseNow = async () => {
  const config = loadFirebaseConfig()
  if (!config.roomId || !config.syncCode) return false
  if (!navigator.onLine) {
    saveFirebaseConfig({ pendingPush: true })
    setSyncStatus('offline')
    return false
  }

  const changeId = generateChangeId()
  ownChangeIds.add(changeId)
  isPushingNow = true
  setSyncStatus('syncing')

  try {
    const envelope = buildCloudEnvelope(changeId)
    const response = await fetch(getRoomEndpoint(config), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(envelope)
    })
    if (response.status === 401 || response.status === 403) {
      setSyncStatus('rules_blocked')
      return false
    }
    if (!response.ok) {
      setSyncStatus('error', `HTTP ${response.status}`)
      return false
    }
    saveFirebaseConfig({
      lastChangeId: changeId,
      lastSyncedAt: nowIso(),
      pendingPush: false
    })
    markDataFromFirebase()
    setSyncStatus('live')
    return true
  } catch (err) {
    saveFirebaseConfig({ pendingPush: true })
    setSyncStatus(navigator.onLine ? 'error' : 'offline', err?.message || '')
    return false
  } finally {
    isPushingNow = false
  }
}

const fetchRoomSnapshot = async (config) => {
  const sep = getRoomEndpoint(config).includes('?') ? '&' : '?'
  const response = await fetch(`${getRoomEndpoint(config)}${sep}t=${Date.now()}`, { cache: 'no-store' })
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

/* ---------- Official Firebase WebSocket Listener + SSE + 4s Heartbeat ---------- */

let firebaseSdkApps = {}

const getFirebaseSdkDb = (dbUrl) => {
  if (typeof window === 'undefined' || !window.firebase?.initializeApp || !window.firebase?.database) {
    return null
  }
  const cleanUrl = normalizeDbUrl(dbUrl)
  if (!firebaseSdkApps[cleanUrl]) {
    const match = cleanUrl.match(/^https:\/\/([^.]+)\./)
    const projectId = (match ? match[1] : 'studyflow-rtdb').replace(/-default-rtdb$/, '')
    const appName = `sf_${Object.keys(firebaseSdkApps).length + 1}`
    firebaseSdkApps[cleanUrl] = window.firebase.initializeApp({ databaseURL: cleanUrl, projectId }, appName)
  }
  return firebaseSdkApps[cleanUrl].database()
}

const closeFirebaseListeners = () => {
  if (activeRealtimeUnsub) {
    try { activeRealtimeUnsub() } catch (_) {}
    activeRealtimeUnsub = null
  }
  if (activeEventSource) {
    try { activeEventSource.close() } catch (_) {}
    activeEventSource = null
  }
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }
}

const clearFirebaseConfig = () => {
  closeFirebaseListeners()
  saveFirebaseConfig({ syncCode: '', roomId: '', lastChangeId: '', pendingPush: false })
  setSyncStatus('disconnected', '')
}

const checkRemoteChangeHeartbeat = async () => {
  if (isPushingNow || isApplyingRemote || !navigator.onLine) return
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  const config = loadFirebaseConfig()
  if (!config.roomId) return

  try {
    const res = await fetch(`${getChangeIdEndpoint(config)}?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const remoteChangeId = await res.json()
    if (!remoteChangeId || ownChangeIds.has(remoteChangeId) || remoteChangeId === config.lastChangeId) {
      if (remoteChangeId) markDataFromFirebase()
      return
    }
    const check = await fetchRoomSnapshot(config)
    if (check.ok && check.remote) {
      applyRemoteEnvelope(check.remote, { force: true, mode: 'replace' })
      setSyncStatus('live')
    }
  } catch (_) {}
}

const attachLiveListeners = (config) => {
  closeFirebaseListeners()
  if (!config.roomId) return

  // 1. Primary: Official Firebase WebSocket SDK (wss://)
  const sdkDb = getFirebaseSdkDb(config.dbUrl)
  if (sdkDb) {
    const roomRef = sdkDb.ref(`rooms/${config.roomId}`)
    const onValue = (snapshot) => {
      const val = snapshot.val()
      if (val) applyRemoteEnvelope(val)
      setSyncStatus('live')
    }
    roomRef.on('value', onValue, (err) => {
      if (String(err?.code || '').toLowerCase().includes('permission')) {
        setSyncStatus('rules_blocked')
      }
    })
    activeRealtimeUnsub = () => roomRef.off('value', onValue)
  } else if (typeof EventSource !== 'undefined') {
    // 2. Fallback: Native EventSource SSE
    try {
      const es = new EventSource(getRoomEndpoint(config))
      activeEventSource = es
      es.addEventListener('open', () => setSyncStatus('live'))
      es.addEventListener('put', (event) => {
        try {
          const packet = JSON.parse(event.data)
          if (packet?.path === '/' && packet.data) applyRemoteEnvelope(packet.data)
          else if (packet?.path && packet.path !== '/') checkRemoteChangeHeartbeat()
          setSyncStatus('live')
        } catch (_) {}
      })
    } catch (_) {}
  }

  // 3. Universal safety net: 4-second lightweight changeId check (24 bytes) for mobile networks
  heartbeatTimer = setInterval(checkRemoteChangeHeartbeat, 4000)
}

/* ---------- Boot Sync, Initial Connect & Manual Pull ---------- */

const startFirebaseLiveSync = async ({ mergeOnFirstLink = false } = {}) => {
  const config = loadFirebaseConfig()
  if (!config.syncCode) {
    setSyncStatus('disconnected')
    return { ok: false, reason: 'not_configured' }
  }

  // Always ensure roomId matches normalized lowercase syncCode
  const expectedRoomId = await deriveRoomId(config.syncCode)
  if (config.roomId !== expectedRoomId) {
    saveFirebaseConfig({ roomId: expectedRoomId, lastChangeId: '' })
  }
  const activeConfig = loadFirebaseConfig()

  if (!navigator.onLine) {
    setSyncStatus('offline')
    return { ok: false, reason: 'offline' }
  }

  setSyncStatus('connecting')
  try {
    const check = await fetchRoomSnapshot(activeConfig)
    if (!check.ok) return check

    const remote = check.remote
    if (!remote) {
      await pushToFirebaseNow()
    } else if (mergeOnFirstLink && hasAnyWorkspaceItems()) {
      // First time linking a device that already has local tasks: merge both and push unified state!
      applyRemoteEnvelope(remote, { force: true, mode: 'merge' })
      await pushToFirebaseNow()
    } else if (activeConfig.pendingPush) {
      // Device edited while offline: merge with remote then push
      applyRemoteEnvelope(remote, { force: true, mode: 'merge' })
      await pushToFirebaseNow()
    } else {
      // Database is Source of Truth: pull remote state unconditionally!
      applyRemoteEnvelope(remote, { force: true, mode: 'replace' })
    }

    setSyncStatus('live')
    attachLiveListeners(loadFirebaseConfig())
    return { ok: true }
  } catch (err) {
    setSyncStatus(navigator.onLine ? 'error' : 'offline', err?.message || '')
    return { ok: false, reason: err?.message || 'network_error' }
  }
}

const connectFirebaseWithCode = async ({ syncCode, dbUrl }) => {
  const cleanCode = normalizeSyncCode(syncCode)
  if (cleanCode.length < 4) return { ok: false, reason: 'short_code' }
  const roomId = await deriveRoomId(cleanCode)
  saveFirebaseConfig({
    dbUrl: normalizeDbUrl(dbUrl || DEFAULT_FIREBASE_DB_URL),
    syncCode: cleanCode,
    roomId,
    lastChangeId: '',
    pendingPush: false
  })
  return startFirebaseLiveSync({ mergeOnFirstLink: true })
}

const forcePullFromFirebase = async () => {
  const config = loadFirebaseConfig()
  if (!config.roomId) return { ok: false, reason: 'not_configured' }
  setSyncStatus('syncing')
  const check = await fetchRoomSnapshot(config)
  if (!check.ok) return check
  if (check.remote) {
    applyRemoteEnvelope(check.remote, { force: true, mode: 'replace' })
  } else {
    await pushToFirebaseNow()
  }
  setSyncStatus('live')
  return { ok: true }
}

/* ---------- Instant Pairing Link Helper ---------- */

const createPairingLink = () => {
  const config = loadFirebaseConfig()
  if (!config.syncCode) return ''
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({
    c: config.syncCode,
    u: config.dbUrl
  }))))
  const isLocalFile = location.protocol === 'file:'
  const baseUrl = isLocalFile ? PUBLIC_WEB_APP_URL : location.href.split('#')[0]
  return `${baseUrl}#/data?pair=${encodeURIComponent(payload)}`
}

const decodePairingParam = (encoded) => {
  try {
    const json = decodeURIComponent(escape(atob(encoded)))
    const parsed = JSON.parse(json)
    if (!parsed?.c || typeof parsed.c !== 'string') return null
    return { syncCode: normalizeSyncCode(parsed.c), dbUrl: parsed.u || DEFAULT_FIREBASE_DB_URL }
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
  }, 180)
}

onDbSaved(scheduleRealtimePush)

window.addEventListener('online', () => {
  if (loadFirebaseConfig().syncCode) startFirebaseLiveSync()
})

window.addEventListener('offline', () => {
  if (loadFirebaseConfig().syncCode) setSyncStatus('offline')
})

window.addEventListener('focus', () => {
  if (loadFirebaseConfig().roomId) checkRemoteChangeHeartbeat()
})

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && loadFirebaseConfig().roomId) {
    checkRemoteChangeHeartbeat()
  }
})
