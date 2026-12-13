// JSON backup download/upload & GitHub Gist cloud sync

const GIST_CONFIG_KEY = 'studyflow-gist-config'
const GIST_FILENAME = 'studyflow-backup.json'
const GIST_DESCRIPTION = 'StudyFlow Study Planner Backup (auto-managed)'
const IMPORT_MODE_KEY = 'studyflow-import-mode'

const createDefaultGistConfig = () => ({
  token: '',
  gistId: '',
  gistUrl: '',
  autoSync: true,
  lastSyncedAt: ''
})

const loadGistConfig = () => {
  try {
    const raw = localStorage.getItem(GIST_CONFIG_KEY)
    if (!raw) return createDefaultGistConfig()
    return { ...createDefaultGistConfig(), ...JSON.parse(raw) }
  } catch (_) {
    return createDefaultGistConfig()
  }
}

const saveGistConfig = (partial) => {
  const updated = { ...loadGistConfig(), ...partial }
  localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(updated))
  return updated
}

const clearGistConfig = () => {
  localStorage.removeItem(GIST_CONFIG_KEY)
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

/* ---------- GitHub Gist Cloud Sync ---------- */

const githubHeaders = (token) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
  'X-GitHub-Api-Version': '2022-11-28'
})

const parseGithubError = async (response) => {
  try {
    const body = await response.json()
    if (body?.message) return `${body.message} (${response.status})`
  } catch (_) {}
  return `HTTP ${response.status}`
}

const findExistingStudyFlowGist = async (token) => {
  const response = await fetch('https://api.github.com/gists?per_page=60', {
    method: 'GET',
    headers: githubHeaders(token)
  })
  if (!response.ok) throw new Error(await parseGithubError(response))
  const gists = await response.json()
  if (!Array.isArray(gists)) return null
  return gists.find((gist) => Boolean(gist?.files?.[GIST_FILENAME])) || null
}

const pushWorkspaceToGist = async ({ token, gistId } = {}) => {
  const config = loadGistConfig()
  const activeToken = (token ?? config.token).trim()
  let activeGistId = (gistId ?? config.gistId).trim()
  if (!activeToken) throw new Error('TOKEN_REQUIRED')

  if (!activeGistId) {
    const existing = await findExistingStudyFlowGist(activeToken)
    if (existing?.id) activeGistId = existing.id
  }

  const content = JSON.stringify(exportBackupPayload(), null, 2)
  const endpoint = activeGistId
    ? `https://api.github.com/gists/${encodeURIComponent(activeGistId)}`
    : 'https://api.github.com/gists'

  const payload = activeGistId
    ? { description: GIST_DESCRIPTION, files: { [GIST_FILENAME]: { content } } }
    : { description: GIST_DESCRIPTION, public: false, files: { [GIST_FILENAME]: { content } } }

  const response = await fetch(endpoint, {
    method: activeGistId ? 'PATCH' : 'POST',
    headers: githubHeaders(activeToken),
    body: JSON.stringify(payload)
  })

  if (!response.ok) throw new Error(await parseGithubError(response))
  const gist = await response.json()
  return saveGistConfig({
    token: activeToken,
    gistId: gist.id,
    gistUrl: gist.html_url || `https://gist.github.com/${gist.id}`,
    lastSyncedAt: nowIso()
  })
}

const pullWorkspaceFromGist = async ({ token, gistId, mode } = {}) => {
  const config = loadGistConfig()
  const activeToken = (token ?? config.token).trim()
  let activeGistId = (gistId ?? config.gistId).trim()
  if (!activeToken) throw new Error('TOKEN_REQUIRED')

  if (!activeGistId) {
    const discovered = await findExistingStudyFlowGist(activeToken)
    if (!discovered?.id) throw new Error('NO_BACKUP_FOUND')
    activeGistId = discovered.id
  }

  const response = await fetch(`https://api.github.com/gists/${encodeURIComponent(activeGistId)}`, {
    method: 'GET',
    headers: githubHeaders(activeToken)
  })
  if (!response.ok) throw new Error(await parseGithubError(response))
  const gist = await response.json()
  const fileEntry = gist?.files?.[GIST_FILENAME] || Object.values(gist?.files || {})[0]
  if (!fileEntry?.content) throw new Error('NO_BACKUP_FOUND')

  const parsed = JSON.parse(fileEntry.content)
  const importResult = importBackupPayload(parsed, mode || getPreferredImportMode(), { silent: true })
  if (!importResult.ok) throw new Error('INVALID_BACKUP')

  saveGistConfig({
    token: activeToken,
    gistId: gist.id,
    gistUrl: gist.html_url || `https://gist.github.com/${gist.id}`,
    lastSyncedAt: nowIso()
  })

  return importResult
}

/* ---------- Debounced Background Auto-Sync ---------- */

let autoSyncTimer = null

const scheduleAutoGistPush = () => {
  const config = loadGistConfig()
  if (!config.autoSync || !config.token) return
  if (autoSyncTimer) clearTimeout(autoSyncTimer)
  autoSyncTimer = setTimeout(async () => {
    try {
      await pushWorkspaceToGist()
    } catch (_) {
      // Background auto-sync failures stay quiet; manual sync reports explicit errors
    }
  }, 1200)
}

onDbSaved(scheduleAutoGistPush)
