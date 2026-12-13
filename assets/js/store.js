// localStorage "database" with export/import, merge/replace, and change hooks

const DB_KEY = 'studyflow-db'
const DEFAULT_SUBJECT_COLOR = '#6259d9'

const DEFAULT_PROFILE = { id: 1, name: 'Student', email: 'Saved on this device' }

const createEmptyDb = () => ({ profile: { ...DEFAULT_PROFILE }, subjects: [], tasks: [], nextId: 1 })

// Older saves had a users list (sign-in version): reuse the first user as the local profile
const resolveProfile = (saved) => {
  if (saved.profile && typeof saved.profile.name === 'string') {
    return {
      id: Number(saved.profile.id) || 1,
      name: saved.profile.name.trim() || DEFAULT_PROFILE.name,
      email: DEFAULT_PROFILE.email
    }
  }
  const legacyUser = saved.users?.[0]
  if (!legacyUser) return { ...DEFAULT_PROFILE }
  return { id: Number(legacyUser.id) || 1, name: String(legacyUser.name || DEFAULT_PROFILE.name), email: DEFAULT_PROFILE.email }
}

const loadDb = () => {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return createEmptyDb()
    const saved = JSON.parse(raw)
    const { users, ...rest } = saved
    return { ...createEmptyDb(), ...rest, profile: resolveProfile(saved) }
  } catch (_) {
    return createEmptyDb()
  }
}

let database = loadDb()
const dbListeners = []

const onDbSaved = (listener) => {
  dbListeners.push(listener)
}

const reloadDb = () => {
  database = loadDb()
}

const saveDb = (options = {}) => {
  localStorage.setItem(DB_KEY, JSON.stringify(database))
  if (!options.silent) dbListeners.forEach((listener) => listener())
}

const takeNextId = () => {
  const id = database.nextId
  database.nextId += 1
  return id
}

const nowIso = () => new Date().toISOString()

/* ---------- Local profile ---------- */

const getCurrentUser = () => database.profile

const updateProfileName = (name) => {
  database.profile.name = name.trim() || DEFAULT_PROFILE.name
  saveDb()
}

/* ---------- Subjects ---------- */

const getSubjects = (userId) => database.subjects.filter((subject) => subject.userId === userId)

const getSubjectsByName = (userId) => getSubjects(userId).sort((a, b) => a.name.localeCompare(b.name))

const getSubject = (userId, subjectId) => database.subjects.find((subject) => subject.userId === userId && subject.id === subjectId) || null

const saveSubject = (userId, subjectId, { name, description, color }) => {
  const existing = subjectId ? getSubject(userId, subjectId) : null
  if (existing) {
    Object.assign(existing, { name, description, color, updatedAt: nowIso() })
  } else {
    database.subjects.push({ id: takeNextId(), userId, name, description, color, createdAt: nowIso(), updatedAt: nowIso() })
  }
  saveDb()
}

const deleteSubject = (userId, subjectId) => {
  database.subjects = database.subjects.filter((subject) => !(subject.userId === userId && subject.id === subjectId))
  database.tasks.forEach((task) => {
    if (task.userId === userId && task.subjectId === subjectId) task.subjectId = null
  })
  saveDb()
}

/* ---------- Tasks ---------- */

const getTasks = (userId) => database.tasks.filter((task) => task.userId === userId)

const getTask = (userId, taskId) => database.tasks.find((task) => task.userId === userId && task.id === taskId) || null

const saveTask = (userId, taskId, { title, description, subjectId, dueDate, priority }) => {
  const existing = taskId ? getTask(userId, taskId) : null
  if (existing) {
    Object.assign(existing, { title, description, subjectId, dueDate, priority, updatedAt: nowIso() })
  } else {
    database.tasks.push({
      id: takeNextId(),
      userId,
      subjectId,
      title,
      description,
      dueDate,
      priority,
      status: 'pending',
      completedAt: null,
      createdAt: nowIso(),
      updatedAt: nowIso()
    })
  }
  saveDb()
}

const toggleTaskStatus = (userId, taskId) => {
  const task = getTask(userId, taskId)
  if (!task) return null
  task.status = task.status === 'completed' ? 'pending' : 'completed'
  task.completedAt = task.status === 'completed' ? nowIso() : null
  task.updatedAt = nowIso()
  saveDb()
  return task
}

const deleteTask = (userId, taskId) => {
  database.tasks = database.tasks.filter((task) => !(task.userId === userId && task.id === taskId))
  saveDb()
}

const getSubjectName = (userId, subjectId) => getSubject(userId, subjectId)?.name || ''

/* ---------- Full Backup Export & Import (Replace / Merge) ---------- */

const exportBackupPayload = () => ({
  version: 1,
  app: 'studyflow',
  exportedAt: nowIso(),
  data: JSON.parse(JSON.stringify(database))
})

const sanitizeSubjectRecord = (raw, userId, fallbackId) => {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.name ?? '').trim().slice(0, 100)
  if (name.length < 1) return null
  const color = /^#[0-9a-fA-F]{6}$/.test(String(raw.color ?? '')) ? String(raw.color) : DEFAULT_SUBJECT_COLOR
  const stamp = nowIso()
  return {
    id: Number(raw.id) > 0 ? Number(raw.id) : fallbackId,
    userId,
    name,
    description: String(raw.description ?? '').trim().slice(0, 500),
    color,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : stamp
  }
}

const sanitizeTaskRecord = (raw, userId, validSubjectIds, fallbackId) => {
  if (!raw || typeof raw !== 'object') return null
  const title = String(raw.title ?? '').trim().slice(0, 180)
  if (title.length < 1) return null
  const rawSubjectId = Number(raw.subjectId) || null
  const rawDue = typeof raw.dueDate === 'string' ? raw.dueDate.trim() : ''
  const dueDate = rawDue && isValidDateKey(rawDue) ? rawDue : null
  const priority = ['low', 'medium', 'high'].includes(raw.priority) ? raw.priority : 'medium'
  const status = raw.status === 'completed' ? 'completed' : 'pending'
  const stamp = nowIso()
  return {
    id: Number(raw.id) > 0 ? Number(raw.id) : fallbackId,
    userId,
    subjectId: rawSubjectId && validSubjectIds.has(rawSubjectId) ? rawSubjectId : null,
    title,
    description: String(raw.description ?? '').trim().slice(0, 2000),
    dueDate,
    priority,
    status,
    completedAt: status === 'completed' ? (typeof raw.completedAt === 'string' ? raw.completedAt : stamp) : null,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : stamp
  }
}

const normalizeBackupPayload = (payload, targetUserId) => {
  if (!payload || typeof payload !== 'object') return null
  const source = payload.data && typeof payload.data === 'object' ? payload.data : payload
  if (!Array.isArray(source.subjects) || !Array.isArray(source.tasks)) return null

  let seq = 1
  const usedSubjectIds = new Set()
  const subjects = []
  source.subjects.forEach((item) => {
    const clean = sanitizeSubjectRecord(item, targetUserId, seq++)
    if (!clean) return
    while (usedSubjectIds.has(clean.id)) clean.id = seq++
    usedSubjectIds.add(clean.id)
    subjects.push(clean)
  })

  const usedTaskIds = new Set()
  const tasks = []
  source.tasks.forEach((item) => {
    const clean = sanitizeTaskRecord(item, targetUserId, usedSubjectIds, seq++)
    if (!clean) return
    while (usedTaskIds.has(clean.id)) clean.id = seq++
    usedTaskIds.add(clean.id)
    tasks.push(clean)
  })

  const importedName = typeof source.profile?.name === 'string' ? source.profile.name.trim().slice(0, 80) : ''
  return { profileName: importedName, subjects, tasks }
}

const importBackupPayload = (payload, mode = 'merge', options = {}) => {
  const userId = database.profile.id
  const normalized = normalizeBackupPayload(payload, userId)
  if (!normalized) return { ok: false }

  if (normalized.profileName && (mode === 'replace' || database.profile.name === DEFAULT_PROFILE.name)) {
    database.profile.name = normalized.profileName
  }

  if (mode === 'replace') {
    const maxSubjectId = normalized.subjects.reduce((max, item) => Math.max(max, item.id), 0)
    const maxTaskId = normalized.tasks.reduce((max, item) => Math.max(max, item.id), 0)
    database.subjects = normalized.subjects
    database.tasks = normalized.tasks
    database.nextId = Math.max(maxSubjectId, maxTaskId, userId) + 1
    saveDb({ silent: Boolean(options.silent) })
    return { ok: true, subjectsCount: database.subjects.length, tasksCount: database.tasks.length }
  }

  // Merge mode: match subjects by case-insensitive name, and deduplicate tasks by (title + dueDate + subjectId)
  const subjectIdMap = new Map()
  normalized.subjects.forEach((incoming) => {
    const match = database.subjects.find((existing) => existing.userId === userId && existing.name.toLowerCase() === incoming.name.toLowerCase())
    if (match) {
      if (!match.description && incoming.description) match.description = incoming.description
      subjectIdMap.set(incoming.id, match.id)
      return
    }
    const newId = takeNextId()
    database.subjects.push({ ...incoming, id: newId, userId })
    subjectIdMap.set(incoming.id, newId)
  })

  normalized.tasks.forEach((incoming) => {
    const mappedSubjectId = incoming.subjectId ? (subjectIdMap.get(incoming.subjectId) || null) : null
    const duplicate = database.tasks.find((existing) =>
      existing.userId === userId &&
      existing.title.toLowerCase() === incoming.title.toLowerCase() &&
      (existing.dueDate || null) === (incoming.dueDate || null) &&
      (existing.subjectId || null) === mappedSubjectId
    )
    if (duplicate) {
      if (incoming.updatedAt > duplicate.updatedAt) {
        Object.assign(duplicate, {
          description: incoming.description || duplicate.description,
          priority: incoming.priority,
          status: incoming.status,
          completedAt: incoming.completedAt,
          updatedAt: incoming.updatedAt
        })
      }
      return
    }
    database.tasks.push({ ...incoming, id: takeNextId(), userId, subjectId: mappedSubjectId })
  })

  saveDb({ silent: Boolean(options.silent) })
  return {
    ok: true,
    subjectsCount: getSubjects(userId).length,
    tasksCount: getTasks(userId).length
  }
}
