// localStorage "database" replacing the PHP/MySQL backend

const DB_KEY = 'studyflow-db'

const DEFAULT_PROFILE = { id: 1, name: 'Student', email: 'Saved on this device' }

const createEmptyDb = () => ({ profile: { ...DEFAULT_PROFILE }, subjects: [], tasks: [], nextId: 1 })

// Older saves had a users list (sign-in version): reuse the first user as the local profile
const resolveProfile = (saved) => {
  if (saved.profile) return saved.profile
  const legacyUser = saved.users?.[0]
  if (!legacyUser) return { ...DEFAULT_PROFILE }
  return { id: legacyUser.id, name: legacyUser.name, email: DEFAULT_PROFILE.email }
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

const reloadDb = () => {
  database = loadDb()
}

const saveDb = () => localStorage.setItem(DB_KEY, JSON.stringify(database))

const takeNextId = () => {
  const id = database.nextId
  database.nextId += 1
  return id
}

const nowIso = () => new Date().toISOString()

/* ---------- Local profile (no sign-in) ---------- */

const getCurrentUser = () => database.profile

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
