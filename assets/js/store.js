// localStorage "database" supporting Tasks (subtasks, tags, repeat, pin, reminders),
// Subjects, Habits (streaks), Focus Sessions (Pomodoro), and full JSON/Gist backup & merge.

const DB_KEY = 'studyflow-db'
const LOCAL_SNAPSHOTS_KEY = 'studyflow-safety-snapshots'
const MAX_LOCAL_SNAPSHOTS = 5
const DEFAULT_SUBJECT_COLOR = '#6259d9'
const VALID_STATUSES = ['pending', 'in_progress', 'completed']
const VALID_PRIORITIES = ['low', 'medium', 'high']
const VALID_REPEATS = ['none', 'daily', 'weekly', 'monthly']

const DEFAULT_PROFILE = { id: 1, name: 'Student', email: 'Saved on this device' }
const DEFAULT_POMO_SETTINGS = { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, dailyGoalMin: 120 }

const createEmptyDb = () => ({
  profile: { ...DEFAULT_PROFILE },
  subjects: [],
  tasks: [],
  habits: [],
  focusSessions: [],
  pomoSettings: { ...DEFAULT_POMO_SETTINGS },
  customHabitSections: [],
  dailyWakeLogs: {},
  activityLog: [],
  nextId: 1,
  updatedAt: ''
})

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

const sanitizePomoSettings = (raw) => {
  const clamp = (val, min, max, fallback) => {
    const num = Number(val)
    if (!Number.isFinite(num)) return fallback
    return Math.max(min, Math.min(max, Math.round(num)))
  }
  return {
    focusMin: clamp(raw?.focusMin, 1, 180, DEFAULT_POMO_SETTINGS.focusMin),
    shortBreakMin: clamp(raw?.shortBreakMin, 1, 60, DEFAULT_POMO_SETTINGS.shortBreakMin),
    longBreakMin: clamp(raw?.longBreakMin, 1, 90, DEFAULT_POMO_SETTINGS.longBreakMin),
    dailyGoalMin: clamp(raw?.dailyGoalMin, 10, 720, DEFAULT_POMO_SETTINGS.dailyGoalMin)
  }
}

const ensureTaskDefaults = (task) => ({
  ...task,
  dueDate: task.dueDate || null,
  dueTime: task.dueTime && isValidTimeKey(task.dueTime) ? task.dueTime : null,
  priority: VALID_PRIORITIES.includes(task.priority) ? task.priority : 'medium',
  status: VALID_STATUSES.includes(task.status) ? task.status : 'pending',
  pinned: Boolean(task.pinned),
  tags: normalizeTagList(task.tags),
  repeat: VALID_REPEATS.includes(task.repeat) ? task.repeat : 'none',
  subtasks: Array.isArray(task.subtasks)
    ? task.subtasks
      .filter((sub) => sub && String(sub.title || '').trim())
      .map((sub, idx) => ({
        id: Number(sub.id) || (idx + 1),
        title: String(sub.title).trim().slice(0, 140),
        done: Boolean(sub.done)
      }))
    : [],
  focusMinutes: Math.max(0, Number(task.focusMinutes) || 0),
  remindedAt: task.remindedAt || null
})

const loadDb = () => {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return createEmptyDb()
    const saved = JSON.parse(raw)
    const { users, ...rest } = saved
    const base = {
      ...createEmptyDb(),
      ...rest,
      profile: resolveProfile(saved),
      pomoSettings: sanitizePomoSettings(saved.pomoSettings)
    }
    base.tasks = Array.isArray(base.tasks) ? base.tasks.map(ensureTaskDefaults) : []
    base.habits = Array.isArray(base.habits) ? base.habits.map(ensureHabitDefaults) : []
    base.focusSessions = Array.isArray(base.focusSessions) ? base.focusSessions : []
    base.customHabitSections = Array.isArray(base.customHabitSections) ? base.customHabitSections : []
    base.dailyWakeLogs = base.dailyWakeLogs && typeof base.dailyWakeLogs === 'object' ? base.dailyWakeLogs : {}
    base.activityLog = Array.isArray(base.activityLog) ? base.activityLog : []
    return base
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

const nextMonotonicIso = (prevIso) => {
  const prevMs = Date.parse(prevIso || '') || 0
  return new Date(Math.max(Date.now(), prevMs + 1)).toISOString()
}

const saveDb = (options = {}) => {
  if (options.updatedAt !== undefined) {
    database.updatedAt = options.updatedAt
  } else if (!options.preserveTimestamp) {
    database.updatedAt = nextMonotonicIso(database.updatedAt)
  }
  localStorage.setItem(DB_KEY, JSON.stringify(database))
  if (!options.silent) dbListeners.forEach((listener) => listener())
}

const getDbUpdatedAt = () => database.updatedAt || ''

const hasAnyWorkspaceItems = () =>
  database.subjects.length > 0 || database.tasks.length > 0 || database.habits.length > 0 || database.focusSessions.length > 0

const takeNextId = () => {
  const id = database.nextId
  database.nextId += 1
  return id
}

const nowIso = () => new Date().toISOString()

/* ---------- Daily Activity Log Engine (max 2000 events) ---------- */

const MAX_ACTIVITY_ENTRIES = 2000

const logActivity = (userId, { type, category, title, detail = '', minutes = 0, icon = '•', dateKey = todayKey(), time = currentTimeHHMM() }) => {
  if (!Array.isArray(database.activityLog)) database.activityLog = []
  database.activityLog.push({
    id: takeNextId(),
    userId,
    dateKey: isValidDateKey(dateKey) ? dateKey : todayKey(),
    time: isValidTimeKey(time) ? time : currentTimeHHMM(),
    timestamp: nowIso(),
    type: String(type || 'event'),
    category: String(category || 'routine'),
    title: String(title || '').trim().slice(0, 180),
    detail: String(detail || '').trim().slice(0, 260),
    minutes: Math.max(0, Math.round(Number(minutes) || 0)),
    icon: String(icon || '•').slice(0, 4)
  })
  if (database.activityLog.length > MAX_ACTIVITY_ENTRIES) {
    database.activityLog = database.activityLog.slice(-MAX_ACTIVITY_ENTRIES)
  }
}

const getActivityLog = (userId, dateKey = '') => {
  const list = Array.isArray(database.activityLog) ? database.activityLog : []
  return list.filter((entry) => entry.userId === userId && (!dateKey || entry.dateKey === dateKey))
}

const getDayArchive = (userId, dateKey = todayKey()) => {
  const safeDate = isValidDateKey(dateKey) ? dateKey : todayKey()
  const events = getActivityLog(userId, safeDate).sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
  const allTasks = getTasks(userId)
  const completedTasks = allTasks.filter((task) => task.status === 'completed' && task.completedAt?.slice(0, 10) === safeDate)
  const scheduledHabits = getHabits(userId).map(ensureHabitDefaults).filter((habit) => isHabitScheduledOnDate(habit, safeDate))
  const completedHabits = scheduledHabits.filter((habit) => (habit.checkins || []).includes(safeDate))
  const missedHabits = scheduledHabits.filter((habit) => !(habit.checkins || []).includes(safeDate))
  const focusMinutes = getFocusMinutesForDate(userId, safeDate)
  const wakeLog = getWakeLog(safeDate)
  return { dateKey: safeDate, wakeLog, events, completedTasks, scheduledHabits, completedHabits, missedHabits, focusMinutes }
}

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
    logActivity(userId, { type: 'subject_add', category: 'tasks', title: name, icon: '▤' })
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

const getSubjectName = (userId, subjectId) => getSubject(userId, subjectId)?.name || ''

/* ---------- Tasks (with Subtasks, Tags, Pin, Repeat, Kanban Status, Reminders) ---------- */

const getTasks = (userId) => database.tasks.filter((task) => task.userId === userId)

const getTask = (userId, taskId) => database.tasks.find((task) => task.userId === userId && task.id === taskId) || null

const getAllTags = (userId) => {
  const seen = new Map()
  getTasks(userId).forEach((task) => {
    (task.tags || []).forEach((tag) => {
      const key = tag.toLowerCase()
      if (!seen.has(key)) seen.set(key, tag)
    })
  })
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

const computeNextRepeatDate = (baseDateKey, repeat) => {
  const anchor = baseDateKey && isValidDateKey(baseDateKey) ? baseDateKey : todayKey()
  if (repeat === 'daily') return addDaysToKey(anchor, 1)
  if (repeat === 'weekly') return addDaysToKey(anchor, 7)
  if (repeat === 'monthly') return addMonthsToKey(anchor, 1)
  return anchor
}

const spawnNextRecurringTask = (task) => {
  if (!task.repeat || task.repeat === 'none') return null
  const nextDueDate = computeNextRepeatDate(task.dueDate, task.repeat)
  const stamp = nowIso()
  const nextTask = ensureTaskDefaults({
    id: takeNextId(),
    userId: task.userId,
    subjectId: task.subjectId,
    title: task.title,
    description: task.description,
    dueDate: nextDueDate,
    dueTime: task.dueTime,
    priority: task.priority,
    status: 'pending',
    pinned: task.pinned,
    tags: [...(task.tags || [])],
    repeat: task.repeat,
    subtasks: (task.subtasks || []).map((sub, idx) => ({ id: idx + 1, title: sub.title, done: false })),
    focusMinutes: 0,
    remindedAt: null,
    completedAt: null,
    createdAt: stamp,
    updatedAt: stamp
  })
  database.tasks.push(nextTask)
  return nextTask
}

const saveTask = (userId, taskId, fields) => {
  const existing = taskId ? getTask(userId, taskId) : null
  const cleanStatus = VALID_STATUSES.includes(fields.status) ? fields.status : (existing?.status || 'pending')
  const cleanSubtasks = Array.isArray(fields.subtasks)
    ? fields.subtasks
      .filter((sub) => sub && String(sub.title || '').trim())
      .map((sub, idx) => ({
        id: Number(sub.id) || (idx + 1),
        title: String(sub.title).trim().slice(0, 140),
        done: Boolean(sub.done)
      }))
    : (existing?.subtasks || [])

  const cleanDueTime = fields.dueTime && isValidTimeKey(fields.dueTime) ? fields.dueTime : null
  const cleanDueDate = fields.dueDate && isValidDateKey(fields.dueDate) ? fields.dueDate : null
  const cleanRepeat = VALID_REPEATS.includes(fields.repeat) ? fields.repeat : (existing?.repeat || 'none')
  const cleanTags = fields.tags !== undefined ? normalizeTagList(fields.tags) : (existing?.tags || [])
  const cleanPinned = fields.pinned !== undefined ? Boolean(fields.pinned) : Boolean(existing?.pinned)

  if (existing) {
    const wasCompleted = existing.status === 'completed'
    const reminderReset = existing.dueDate !== cleanDueDate || existing.dueTime !== cleanDueTime
    Object.assign(existing, {
      title: fields.title,
      description: fields.description ?? existing.description,
      subjectId: fields.subjectId ?? null,
      dueDate: cleanDueDate,
      dueTime: cleanDueTime,
      priority: VALID_PRIORITIES.includes(fields.priority) ? fields.priority : existing.priority,
      status: cleanStatus,
      pinned: cleanPinned,
      tags: cleanTags,
      repeat: cleanRepeat,
      subtasks: cleanSubtasks,
      remindedAt: reminderReset ? null : existing.remindedAt,
      completedAt: cleanStatus === 'completed' ? (existing.completedAt || nowIso()) : null,
      updatedAt: nowIso()
    })
    if (!wasCompleted && cleanStatus === 'completed') spawnNextRecurringTask(existing)
    saveDb()
    return existing
  }

  const stamp = nowIso()
  const created = ensureTaskDefaults({
    id: takeNextId(),
    userId,
    subjectId: fields.subjectId ?? null,
    title: fields.title,
    description: fields.description || '',
    dueDate: cleanDueDate,
    dueTime: cleanDueTime,
    priority: VALID_PRIORITIES.includes(fields.priority) ? fields.priority : 'medium',
    status: cleanStatus,
    pinned: cleanPinned,
    tags: cleanTags,
    repeat: cleanRepeat,
    subtasks: cleanSubtasks,
    focusMinutes: 0,
    remindedAt: null,
    completedAt: cleanStatus === 'completed' ? stamp : null,
    createdAt: stamp,
    updatedAt: stamp
  })
  database.tasks.push(created)
  logActivity(userId, { type: 'task_add', category: 'tasks', title: created.title, detail: getSubjectName(userId, created.subjectId), icon: '＋' })
  saveDb()
  return created
}

const setTaskStatus = (userId, taskId, nextStatus) => {
  const task = getTask(userId, taskId)
  if (!task || !VALID_STATUSES.includes(nextStatus)) return null
  const wasCompleted = task.status === 'completed'
  task.status = nextStatus
  task.completedAt = nextStatus === 'completed' ? nowIso() : null
  task.updatedAt = nowIso()
  let spawned = null
  if (!wasCompleted && nextStatus === 'completed') {
    spawned = spawnNextRecurringTask(task)
    logActivity(userId, { type: 'task_done', category: 'tasks', title: task.title, detail: getSubjectName(userId, task.subjectId), icon: '✓' })
  } else if (nextStatus === 'in_progress') {
    logActivity(userId, { type: 'task_stage', category: 'tasks', title: task.title, icon: '▶' })
  }
  saveDb()
  return { task, spawned }
}

const toggleTaskStatus = (userId, taskId) => {
  const task = getTask(userId, taskId)
  if (!task) return null
  const nextStatus = task.status === 'completed' ? 'pending' : 'completed'
  return setTaskStatus(userId, taskId, nextStatus)
}

const toggleTaskPin = (userId, taskId) => {
  const task = getTask(userId, taskId)
  if (!task) return null
  task.pinned = !task.pinned
  task.updatedAt = nowIso()
  saveDb()
  return task
}

const toggleSubtaskStatus = (userId, taskId, subtaskId) => {
  const task = getTask(userId, taskId)
  if (!task || !Array.isArray(task.subtasks)) return null
  const sub = task.subtasks.find((item) => item.id === subtaskId)
  if (!sub) return null
  sub.done = !sub.done
  task.updatedAt = nowIso()
  if (sub.done) {
    logActivity(userId, { type: 'subtask_done', category: 'tasks', title: sub.title, detail: task.title, icon: '☑' })
  }
  saveDb()
  return task
}

const markTaskReminded = (userId, taskId) => {
  const task = getTask(userId, taskId)
  if (!task) return
  task.remindedAt = nowIso()
  saveDb({ silent: true, preserveTimestamp: true })
}

const deleteTask = (userId, taskId) => {
  const existing = getTask(userId, taskId)
  database.tasks = database.tasks.filter((task) => !(task.userId === userId && task.id === taskId))
  if (existing) {
    logActivity(userId, { type: 'task_delete', category: 'tasks', title: existing.title, icon: '🗑' })
  }
  saveDb()
}

/* ---------- Habits, Schedules, Sections, Logs & Wake-Up Engine ---------- */

const VALID_HABIT_FREQ = ['daily', 'weekly', 'interval']
const ALL_WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6] // 0 = Mon .. 6 = Sun

const getMondayDayIndex = (dateKey) => (parseDateKey(dateKey).getDay() + 6) % 7

const normalizeHabitDays = (rawDays) => {
  const list = coerceToArray(rawDays)
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  const unique = [...new Set(list)].sort((a, b) => a - b)
  return unique.length > 0 ? unique : [...ALL_WEEK_DAYS]
}

const normalizeHabitReminders = (rawReminders) => {
  const list = coerceToArray(rawReminders)
    .map((item) => String(item || '').trim())
    .filter((item) => isValidTimeKey(item))
  return [...new Set(list)].sort()
}

const ensureHabitDefaults = (habit) => {
  const freq = VALID_HABIT_FREQ.includes(habit?.frequencyType) ? habit.frequencyType : 'daily'
  const rawGoalDays = habit?.goalDays
  const goalDays = rawGoalDays === 'forever' || !rawGoalDays
    ? 'forever'
    : Math.max(1, Math.min(3650, Math.round(Number(rawGoalDays) || 30)))
  const rawStart = typeof habit?.startDate === 'string' && isValidDateKey(habit.startDate)
    ? habit.startDate
    : (typeof habit?.createdAt === 'string' && isValidDateKey(habit.createdAt.slice(0, 10)) ? habit.createdAt.slice(0, 10) : todayKey())
  const logs = habit?.logs && typeof habit.logs === 'object' ? habit.logs : {}

  return {
    ...habit,
    icon: String(habit?.icon || '🔥').trim().slice(0, 4) || '🔥',
    color: /^#[0-9a-fA-F]{6}$/.test(String(habit?.color || '')) ? habit.color : DEFAULT_SUBJECT_COLOR,
    frequencyType: freq,
    daysOfWeek: normalizeHabitDays(habit?.daysOfWeek),
    targetPerWeek: Math.max(1, Math.min(7, Number(habit?.targetPerWeek) || 7)),
    intervalDays: Math.max(2, Math.min(30, Number(habit?.intervalDays) || 2)),
    goalType: habit?.goalType === 'amount' ? 'amount' : 'all',
    goalAmount: Math.max(1, Math.min(9999, Number(habit?.goalAmount) || 1)),
    goalUnit: String(habit?.goalUnit || '').trim().slice(0, 24),
    durationMinutes: Math.max(0, Math.min(480, Math.round(Number(habit?.durationMinutes) || 0))),
    startDate: rawStart,
    goalDays,
    section: String(habit?.section || 'others').trim().slice(0, 40) || 'others',
    reminders: normalizeHabitReminders(habit?.reminders),
    autoLogPopup: Boolean(habit?.autoLogPopup),
    logs,
    extraDates: [...new Set(coerceToArray(habit?.extraDates).filter((d) => typeof d === 'string' && isValidDateKey(d)))].sort(),
    checkins: [...new Set(coerceToArray(habit?.checkins).filter((d) => typeof d === 'string' && isValidDateKey(d)))].sort()
  }
}

const isHabitScheduledOnDate = (habit, dateKey = todayKey()) => {
  const clean = ensureHabitDefaults(habit)
  if (clean.extraDates.includes(dateKey)) return true
  if (dateKey < clean.startDate) return false
  if (clean.goalDays !== 'forever') {
    const elapsed = daysBetween(clean.startDate, dateKey)
    if (elapsed >= clean.goalDays) return false
  }
  if (clean.frequencyType === 'daily') {
    return clean.daysOfWeek.includes(getMondayDayIndex(dateKey))
  }
  if (clean.frequencyType === 'interval') {
    const diff = daysBetween(clean.startDate, dateKey)
    return diff >= 0 && (diff % clean.intervalDays === 0)
  }
  return true
}

const getCustomHabitSections = () => Array.isArray(database.customHabitSections) ? database.customHabitSections : []

const addCustomHabitSection = (name) => {
  const clean = String(name || '').trim().slice(0, 32)
  if (!clean) return ''
  const builtIns = ['morning', 'afternoon', 'night', 'others']
  if (builtIns.includes(clean.toLowerCase())) return clean.toLowerCase()
  if (!Array.isArray(database.customHabitSections)) database.customHabitSections = []
  const exists = database.customHabitSections.find((item) => item.toLowerCase() === clean.toLowerCase())
  if (exists) return exists
  database.customHabitSections.push(clean)
  saveDb()
  return clean
}

const getHabits = (userId) => database.habits.filter((habit) => habit.userId === userId)

const getHabit = (userId, habitId) => database.habits.find((habit) => habit.userId === userId && habit.id === habitId) || null

const saveHabit = (userId, habitId, fields) => {
  const existing = habitId ? getHabit(userId, habitId) : null
  const stamp = nowIso()
  const baseFields = ensureHabitDefaults({
    ...(existing || {}),
    ...fields,
    name: String(fields.name || '').trim().slice(0, 80)
  })

  if (existing) {
    Object.assign(existing, baseFields, { id: existing.id, userId, updatedAt: stamp })
  } else {
    database.habits.push({
      ...baseFields,
      id: takeNextId(),
      userId,
      checkins: [],
      logs: {},
      createdAt: stamp,
      updatedAt: stamp
    })
  }
  saveDb()
}

const deleteHabit = (userId, habitId) => {
  database.habits = database.habits.filter((habit) => !(habit.userId === userId && habit.id === habitId))
  saveDb()
}

const toggleHabitCheckin = (userId, habitId, dateKey = todayKey()) => {
  const habit = getHabit(userId, habitId)
  if (!habit || !isValidDateKey(dateKey)) return null
  const set = new Set(habit.checkins || [])
  const nowChecked = !set.has(dateKey)
  if (nowChecked) set.add(dateKey)
  else set.delete(dateKey)
  habit.checkins = [...set].sort()
  habit.updatedAt = nowIso()

  // Sync habit study duration with daily focusSessions (add on check, remove on uncheck)
  database.focusSessions = database.focusSessions.filter(
    (session) => !(session.userId === userId && session.habitId === habit.id && (session.dateKey || session.completedAt?.slice(0, 10)) === dateKey)
  )
  const durationMin = Math.max(0, Math.round(Number(habit.durationMinutes) || 0))
  let loggedMinutes = 0
  if (nowChecked && durationMin > 0) {
    database.focusSessions.push({
      id: takeNextId(),
      userId,
      taskId: null,
      subjectId: null,
      habitId: habit.id,
      taskTitle: `${habit.icon} ${habit.name}`,
      durationMinutes: durationMin,
      mode: 'habit',
      dateKey,
      completedAt: nowIso()
    })
    loggedMinutes = durationMin
  }
  if (nowChecked) {
    logActivity(userId, {
      type: 'habit_done',
      category: 'habits',
      title: habit.name,
      minutes: loggedMinutes,
      icon: habit.icon || '🔥',
      dateKey
    })
  }

  saveDb()
  return { habit, checked: nowChecked, loggedMinutes }
}

const saveHabitLog = (userId, habitId, dateKey, note) => {
  const habit = getHabit(userId, habitId)
  if (!habit || !isValidDateKey(dateKey)) return null
  if (!habit.logs || typeof habit.logs !== 'object') habit.logs = {}
  const cleanNote = String(note || '').trim().slice(0, 300)
  if (cleanNote) {
    habit.logs[dateKey] = cleanNote
    logActivity(userId, { type: 'habit_log', category: 'habits', title: habit.name, detail: cleanNote, icon: '📝', dateKey })
  } else {
    delete habit.logs[dateKey]
  }
  habit.updatedAt = nowIso()
  saveDb()
  return habit
}

const copyHabitToDate = (userId, habitId, targetDateKey) => {
  const habit = getHabit(userId, habitId)
  if (!habit || !isValidDateKey(targetDateKey)) return null
  const set = new Set(habit.extraDates || [])
  set.add(targetDateKey)
  habit.extraDates = [...set].sort()
  habit.updatedAt = nowIso()
  logActivity(userId, { type: 'habit_copy', category: 'habits', title: habit.name, detail: targetDateKey, icon: '📋', dateKey: todayKey() })
  saveDb()
  return habit
}

const getWakeLog = (dateKey = todayKey()) => {
  const logs = database.dailyWakeLogs || {}
  return logs[dateKey] || { wakeTime: '', eveningNote: '' }
}

const setWakeUpTime = (dateKey = todayKey(), timeHHMM = currentTimeHHMM()) => {
  if (!isValidTimeKey(timeHHMM)) return null
  if (!database.dailyWakeLogs || typeof database.dailyWakeLogs !== 'object') database.dailyWakeLogs = {}
  const existing = database.dailyWakeLogs[dateKey] || {}
  database.dailyWakeLogs[dateKey] = { ...existing, wakeTime: timeHHMM, wokenAt: nowIso() }
  logActivity(database.profile.id, { type: 'wake_up', category: 'routine', title: timeHHMM, icon: '☀️', dateKey, time: timeHHMM })
  saveDb()
  return database.dailyWakeLogs[dateKey]
}

const recordWakeUpNow = (dateKey = todayKey()) => setWakeUpTime(dateKey, currentTimeHHMM())

const saveEveningNote = (dateKey, note) => {
  if (!database.dailyWakeLogs || typeof database.dailyWakeLogs !== 'object') database.dailyWakeLogs = {}
  const existing = database.dailyWakeLogs[dateKey] || {}
  const cleanNote = String(note || '').trim().slice(0, 1000)
  database.dailyWakeLogs[dateKey] = { ...existing, eveningNote: cleanNote }
  if (cleanNote) {
    logActivity(database.profile.id, { type: 'evening_note', category: 'routine', title: cleanNote.slice(0, 120), icon: '🌙', dateKey })
  }
  saveDb()
  return database.dailyWakeLogs[dateKey]
}

const computeHabitStats = (habit) => {
  const set = new Set(habit.checkins || [])
  const today = todayKey()
  const yesterday = addDaysToKey(today, -1)

  let currentStreak = 0
  let cursor = set.has(today) ? today : (set.has(yesterday) ? yesterday : '')
  while (cursor && set.has(cursor)) {
    currentStreak += 1
    cursor = addDaysToKey(cursor, -1)
  }

  const sorted = [...set].sort()
  let bestStreak = 0
  let run = 0
  sorted.forEach((key, idx) => {
    if (idx === 0 || daysBetween(sorted[idx - 1], key) === 1) run += 1
    else run = 1
    if (run > bestStreak) bestStreak = run
  })

  const last7Keys = getLastNDaysKeys(7)
  const doneLast7 = last7Keys.filter((key) => set.has(key)).length

  return {
    currentStreak,
    bestStreak,
    doneToday: set.has(today),
    doneLast7,
    totalCheckins: sorted.length
  }
}

/* ---------- Pomodoro Settings & Focus Sessions ---------- */

const getPomoSettings = () => sanitizePomoSettings(database.pomoSettings)

const savePomoSettings = (settings) => {
  database.pomoSettings = sanitizePomoSettings({ ...database.pomoSettings, ...settings })
  saveDb()
  return database.pomoSettings
}

const getFocusSessions = (userId) => database.focusSessions.filter((session) => session.userId === userId)

const VALID_FOCUS_MODES = ['pomo', 'stopwatch', 'habit', 'manual']

const recordFocusSession = (userId, { taskId, durationMinutes, mode = 'pomo', dateKey = todayKey() }) => {
  const minutes = Math.max(1, Math.min(720, Math.round(Number(durationMinutes) || 0)))
  const safeDate = isValidDateKey(dateKey) ? dateKey : todayKey()
  const safeMode = VALID_FOCUS_MODES.includes(mode) ? mode : 'pomo'
  const task = taskId ? getTask(userId, Number(taskId)) : null
  if (task) {
    task.focusMinutes = (Number(task.focusMinutes) || 0) + minutes
    task.updatedAt = nowIso()
  }
  const entry = {
    id: takeNextId(),
    userId,
    taskId: task ? task.id : null,
    subjectId: task ? task.subjectId : null,
    habitId: null,
    taskTitle: task ? task.title : '',
    durationMinutes: minutes,
    mode: safeMode,
    dateKey: safeDate,
    completedAt: nowIso()
  }
  database.focusSessions.push(entry)
  logActivity(userId, {
    type: 'focus_session',
    category: 'focus',
    title: entry.taskTitle || (safeMode === 'manual' ? 'Manual study' : 'Pomodoro'),
    minutes: entry.durationMinutes,
    icon: '🍅',
    dateKey: entry.dateKey
  })
  saveDb()
  return entry
}

const deleteFocusSession = (userId, sessionId) => {
  const existing = database.focusSessions.find((s) => s.userId === userId && s.id === sessionId)
  if (!existing) return false
  if (existing.taskId) {
    const task = getTask(userId, existing.taskId)
    if (task) task.focusMinutes = Math.max(0, (Number(task.focusMinutes) || 0) - (Number(existing.durationMinutes) || 0))
  }
  database.focusSessions = database.focusSessions.filter((s) => !(s.userId === userId && s.id === sessionId))
  saveDb()
  return true
}

const getFocusMinutesForDate = (userId, dateKey = todayKey()) => getFocusSessions(userId)
  .filter((session) => (session.dateKey || session.completedAt?.slice(0, 10)) === dateKey)
  .reduce((sum, session) => sum + (Number(session.durationMinutes) || 0), 0)

const getSubjectFocusMinutes = (userId, subjectId) => {
  const fromSessions = getFocusSessions(userId)
    .filter((session) => session.subjectId === subjectId)
    .reduce((sum, session) => sum + (Number(session.durationMinutes) || 0), 0)
  return fromSessions
}

const getWeeklyOverview = (userId) => {
  const days = getLastNDaysKeys(7)
  const tasks = getTasks(userId)
  const sessions = getFocusSessions(userId)

  return days.map((dateKey) => {
    const completedTasks = tasks.filter((task) => task.status === 'completed' && task.completedAt?.slice(0, 10) === dateKey).length
    const focusMinutes = sessions
      .filter((session) => (session.dateKey || session.completedAt?.slice(0, 10)) === dateKey)
      .reduce((sum, session) => sum + (Number(session.durationMinutes) || 0), 0)
    return { dateKey, completedTasks, focusMinutes }
  })
}

/* ---------- Full Backup Export & Import (Replace / Merge) ---------- */

const exportBackupPayload = () => ({
  version: 2,
  app: 'studyflow',
  exportedAt: nowIso(),
  data: JSON.parse(JSON.stringify(database))
})

/* ---------- Automatic Local Safety Snapshots (last 5) ---------- */

const getLocalSafetySnapshots = () => {
  try {
    const raw = localStorage.getItem(LOCAL_SNAPSHOTS_KEY)
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch (_) {
    return []
  }
}

const createLocalSafetySnapshot = (reason = 'auto') => {
  if (!hasAnyWorkspaceItems()) return null
  const existing = getLocalSafetySnapshots()
  const entry = {
    id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    reason,
    savedAt: nowIso(),
    tasksCount: database.tasks.length,
    habitsCount: database.habits.length,
    subjectsCount: database.subjects.length,
    payload: exportBackupPayload()
  }
  const updated = [entry, ...existing].slice(0, MAX_LOCAL_SNAPSHOTS)
  try {
    localStorage.setItem(LOCAL_SNAPSHOTS_KEY, JSON.stringify(updated))
  } catch (_) {}
  return entry
}

const restoreLocalSafetySnapshot = (snapshotId) => {
  const found = getLocalSafetySnapshots().find((item) => item.id === snapshotId)
  if (!found?.payload) return { ok: false }
  return importBackupPayload(found.payload, 'replace', { skipSnapshot: true })
}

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
  const rawTime = typeof raw.dueTime === 'string' ? raw.dueTime.trim() : ''
  const dueTime = rawTime && isValidTimeKey(rawTime) ? rawTime : null
  const priority = VALID_PRIORITIES.includes(raw.priority) ? raw.priority : 'medium'
  const status = VALID_STATUSES.includes(raw.status) ? raw.status : 'pending'
  const stamp = nowIso()

  return ensureTaskDefaults({
    id: Number(raw.id) > 0 ? Number(raw.id) : fallbackId,
    userId,
    subjectId: rawSubjectId && validSubjectIds.has(rawSubjectId) ? rawSubjectId : null,
    title,
    description: String(raw.description ?? '').trim().slice(0, 2000),
    dueDate,
    dueTime,
    priority,
    status,
    pinned: Boolean(raw.pinned),
    tags: normalizeTagList(raw.tags),
    repeat: VALID_REPEATS.includes(raw.repeat) ? raw.repeat : 'none',
    subtasks: coerceToArray(raw.subtasks),
    focusMinutes: Math.max(0, Number(raw.focusMinutes) || 0),
    remindedAt: typeof raw.remindedAt === 'string' ? raw.remindedAt : null,
    completedAt: status === 'completed' ? (typeof raw.completedAt === 'string' ? raw.completedAt : stamp) : null,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : stamp
  })
}

const sanitizeHabitRecord = (raw, userId, fallbackId) => {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.name ?? '').trim().slice(0, 80)
  if (name.length < 1) return null
  const stamp = nowIso()
  return ensureHabitDefaults({
    ...raw,
    id: Number(raw.id) > 0 ? Number(raw.id) : fallbackId,
    userId,
    name,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : stamp,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : stamp
  })
}

const sanitizeFocusSessionRecord = (raw, userId, fallbackId) => {
  if (!raw || typeof raw !== 'object') return null
  const durationMinutes = Math.max(1, Math.round(Number(raw.durationMinutes) || 0))
  const completedAt = typeof raw.completedAt === 'string' && raw.completedAt ? raw.completedAt : nowIso()
  const rawDateKey = typeof raw.dateKey === 'string' && isValidDateKey(raw.dateKey) ? raw.dateKey : completedAt.slice(0, 10)
  return {
    id: Number(raw.id) > 0 ? Number(raw.id) : fallbackId,
    userId,
    taskId: Number(raw.taskId) || null,
    subjectId: Number(raw.subjectId) || null,
    habitId: Number(raw.habitId) || null,
    taskTitle: String(raw.taskTitle ?? '').trim().slice(0, 180),
    durationMinutes,
    mode: VALID_FOCUS_MODES.includes(raw.mode) ? raw.mode : 'pomo',
    dateKey: isValidDateKey(rawDateKey) ? rawDateKey : todayKey(),
    completedAt
  }
}

const coerceToArray = (value) => {
  if (Array.isArray(value)) return value
  if (value && typeof value === 'object') return Object.values(value)
  return []
}

const normalizeBackupPayload = (rawPayload, targetUserId) => {
  if (!rawPayload || typeof rawPayload !== 'object') return null
  let payload = rawPayload
  if (typeof rawPayload.payloadJson === 'string') {
    try { payload = JSON.parse(rawPayload.payloadJson) } catch (_) { return null }
  }
  const source = payload.data && typeof payload.data === 'object' ? payload.data : payload
  if (!source || typeof source !== 'object') return null

  const looksLikeStudyFlow =
    payload.app === 'studyflow' ||
    typeof payload.version === 'number' ||
    Array.isArray(source.subjects) ||
    Array.isArray(source.tasks) ||
    Boolean(source.profile && typeof source.profile === 'object')
  if (!looksLikeStudyFlow) return null

  let seq = 1
  const usedSubjectIds = new Set()
  const subjects = []
  coerceToArray(source.subjects).forEach((item) => {
    const clean = sanitizeSubjectRecord(item, targetUserId, seq++)
    if (!clean) return
    while (usedSubjectIds.has(clean.id)) clean.id = seq++
    usedSubjectIds.add(clean.id)
    subjects.push(clean)
  })

  const usedTaskIds = new Set()
  const tasks = []
  coerceToArray(source.tasks).forEach((item) => {
    const clean = sanitizeTaskRecord(item, targetUserId, usedSubjectIds, seq++)
    if (!clean) return
    while (usedTaskIds.has(clean.id)) clean.id = seq++
    usedTaskIds.add(clean.id)
    tasks.push(clean)
  })

  const usedHabitIds = new Set()
  const habits = []
  coerceToArray(source.habits).forEach((item) => {
    const clean = sanitizeHabitRecord(item, targetUserId, seq++)
    if (!clean) return
    while (usedHabitIds.has(clean.id)) clean.id = seq++
    usedHabitIds.add(clean.id)
    habits.push(clean)
  })

  const usedSessionIds = new Set()
  const focusSessions = []
  coerceToArray(source.focusSessions).forEach((item) => {
    const clean = sanitizeFocusSessionRecord(item, targetUserId, seq++)
    if (!clean) return
    while (usedSessionIds.has(clean.id)) clean.id = seq++
    usedSessionIds.add(clean.id)
    focusSessions.push(clean)
  })

  const importedName = typeof source.profile?.name === 'string' ? source.profile.name.trim().slice(0, 80) : ''
  const pomoSettings = source.pomoSettings ? sanitizePomoSettings(source.pomoSettings) : null
  const customHabitSections = coerceToArray(source.customHabitSections)
    .map((s) => String(s || '').trim().slice(0, 32))
    .filter(Boolean)
  const dailyWakeLogs = source.dailyWakeLogs && typeof source.dailyWakeLogs === 'object' ? source.dailyWakeLogs : {}
  const activityLog = coerceToArray(source.activityLog)
    .filter((item) => item && typeof item === 'object' && item.dateKey)
    .map((item) => ({
      id: Number(item.id) > 0 ? Number(item.id) : seq++,
      userId: targetUserId,
      dateKey: isValidDateKey(item.dateKey) ? item.dateKey : todayKey(),
      time: isValidTimeKey(item.time) ? item.time : '00:00',
      timestamp: typeof item.timestamp === 'string' ? item.timestamp : nowIso(),
      type: String(item.type || 'event'),
      category: String(item.category || 'routine'),
      title: String(item.title || '').slice(0, 180),
      detail: String(item.detail || '').slice(0, 260),
      minutes: Math.max(0, Math.round(Number(item.minutes) || 0)),
      icon: String(item.icon || '•').slice(0, 4)
    }))
    .slice(-MAX_ACTIVITY_ENTRIES)
  return { profileName: importedName, subjects, tasks, habits, focusSessions, pomoSettings, customHabitSections, dailyWakeLogs, activityLog }
}

const importBackupPayload = (payload, mode = 'merge', options = {}) => {
  const userId = database.profile.id
  const normalized = normalizeBackupPayload(payload, userId)
  if (!normalized) return { ok: false }

  if (normalized.profileName && (mode === 'replace' || database.profile.name === DEFAULT_PROFILE.name)) {
    database.profile.name = normalized.profileName
  }
  if (normalized.pomoSettings) {
    database.pomoSettings = normalized.pomoSettings
  }

  if (mode === 'replace') {
    if (!options.skipSnapshot) createLocalSafetySnapshot(options.snapshotReason || 'before-replace')

    // Preserve local history & daily wake logs (union merge) so past days are NEVER wiped accidentally
    const mergedWakeLogs = { ...(database.dailyWakeLogs || {}), ...(normalized.dailyWakeLogs || {}) }
    const mergedActivity = Array.isArray(database.activityLog) ? [...database.activityLog] : []
    ;(normalized.activityLog || []).forEach((incoming) => {
      const dup = mergedActivity.some((ex) => ex.timestamp === incoming.timestamp && ex.type === incoming.type && ex.title === incoming.title)
      if (!dup) mergedActivity.push(incoming)
    })
    const trimmedActivity = mergedActivity.slice(-MAX_ACTIVITY_ENTRIES)

    const maxId = [
      ...normalized.subjects,
      ...normalized.tasks,
      ...normalized.habits,
      ...normalized.focusSessions,
      ...trimmedActivity
    ].reduce((max, item) => Math.max(max, item.id || 0), userId)

    database.subjects = normalized.subjects
    database.tasks = normalized.tasks
    database.habits = normalized.habits
    database.focusSessions = normalized.focusSessions
    database.customHabitSections = [...new Set([...(database.customHabitSections || []), ...(normalized.customHabitSections || [])])]
    database.dailyWakeLogs = mergedWakeLogs
    database.activityLog = trimmedActivity
    database.nextId = maxId + 1
    saveDb({ silent: Boolean(options.silent), updatedAt: options.remoteUpdatedAt })
    return {
      ok: true,
      subjectsCount: database.subjects.length,
      tasksCount: database.tasks.length,
      habitsCount: database.habits.length
    }
  }

  // Merge mode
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
          dueTime: incoming.dueTime || duplicate.dueTime,
          priority: incoming.priority,
          status: incoming.status,
          pinned: incoming.pinned || duplicate.pinned,
          tags: normalizeTagList([...(duplicate.tags || []), ...(incoming.tags || [])]),
          repeat: incoming.repeat !== 'none' ? incoming.repeat : duplicate.repeat,
          subtasks: incoming.subtasks.length >= duplicate.subtasks.length ? incoming.subtasks : duplicate.subtasks,
          focusMinutes: Math.max(duplicate.focusMinutes || 0, incoming.focusMinutes || 0),
          completedAt: incoming.completedAt,
          updatedAt: incoming.updatedAt
        })
      }
      return
    }
    database.tasks.push({ ...incoming, id: takeNextId(), userId, subjectId: mappedSubjectId })
  })

  normalized.habits.forEach((incoming) => {
    const match = database.habits.find((existing) => existing.userId === userId && existing.name.toLowerCase() === incoming.name.toLowerCase())
    if (match) {
      match.checkins = [...new Set([...(match.checkins || []), ...(incoming.checkins || [])])].sort()
      match.extraDates = [...new Set([...(match.extraDates || []), ...(incoming.extraDates || [])])].sort()
      return
    }
    database.habits.push({ ...incoming, id: takeNextId(), userId })
  })

  normalized.focusSessions.forEach((incoming) => {
    const exists = database.focusSessions.some((existing) => existing.completedAt === incoming.completedAt && existing.durationMinutes === incoming.durationMinutes)
    if (!exists) database.focusSessions.push({ ...incoming, id: takeNextId(), userId })
  })

  database.customHabitSections = [...new Set([...(database.customHabitSections || []), ...(normalized.customHabitSections || [])])]
  database.dailyWakeLogs = { ...(normalized.dailyWakeLogs || {}), ...(database.dailyWakeLogs || {}) }
  if (!Array.isArray(database.activityLog)) database.activityLog = []
  ;(normalized.activityLog || []).forEach((incoming) => {
    const dup = database.activityLog.some((ex) => ex.timestamp === incoming.timestamp && ex.type === incoming.type && ex.title === incoming.title)
    if (!dup) database.activityLog.push({ ...incoming, id: takeNextId(), userId })
  })
  if (database.activityLog.length > MAX_ACTIVITY_ENTRIES) {
    database.activityLog = database.activityLog.slice(-MAX_ACTIVITY_ENTRIES)
  }

  saveDb({ silent: Boolean(options.silent) })
  return {
    ok: true,
    subjectsCount: getSubjects(userId).length,
    tasksCount: getTasks(userId).length,
    habitsCount: getHabits(userId).length
  }
}
