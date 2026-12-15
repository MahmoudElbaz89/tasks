// TickTick-style Smart Quick-Add parser (Arabic & English), Eisenhower Matrix logic & Reminders

const PRIORITY_TOKEN_MAP = {
  '!high': 'high',
  '!h': 'high',
  '!1': 'high',
  '!عالية': 'high',
  '!عالي': 'high',
  '!مهم': 'high',
  '!medium': 'medium',
  '!med': 'medium',
  '!m': 'medium',
  '!2': 'medium',
  '!متوسطة': 'medium',
  '!متوسط': 'medium',
  '!low': 'low',
  '!l': 'low',
  '!3': 'low',
  '!منخفضة': 'low',
  '!منخفض': 'low'
}

const REPEAT_TOKEN_MAP = {
  '@daily': 'daily',
  'daily': 'daily',
  '@يوميا': 'daily',
  'يوميا': 'daily',
  'يومياً': 'daily',
  '@weekly': 'weekly',
  '@اسبوعيا': 'weekly',
  'اسبوعيا': 'weekly',
  'أسبوعياً': 'weekly',
  '@monthly': 'monthly',
  '@شهريا': 'monthly',
  'شهريا': 'monthly',
  'شهرياً': 'monthly'
}

const TODAY_TOKENS = new Set(['@today', 'today', '@اليوم', 'اليوم'])
const TOMORROW_TOKENS = new Set(['@tomorrow', 'tomorrow', 'tmr', '@غدا', '@غداً', 'غدا', 'غداً', 'بكرة'])

const parseQuickTaskInput = (rawInput, defaultSmartFilter = 'all') => {
  const tokens = String(rawInput || '').trim().split(/\s+/).filter(Boolean)
  const tags = []
  const titleWords = []
  let priority = 'medium'
  let dueDate = null
  let dueTime = null
  let repeat = 'none'

  tokens.forEach((token) => {
    const lower = token.toLowerCase()

    if (token.startsWith('#') && token.length > 1) {
      const cleanTag = token.replace(/^#+/, '').replace(/[,،]+$/, '').slice(0, 28)
      if (cleanTag) tags.push(cleanTag)
      return
    }

    if (PRIORITY_TOKEN_MAP[lower]) {
      priority = PRIORITY_TOKEN_MAP[lower]
      return
    }

    if (REPEAT_TOKEN_MAP[lower] && (token.startsWith('@') || lower.includes('يومي') || lower.includes('اسبوعي') || lower.includes('أسبوعي') || lower.includes('شهري'))) {
      repeat = REPEAT_TOKEN_MAP[lower]
      return
    }

    if (TODAY_TOKENS.has(lower)) {
      dueDate = todayKey()
      return
    }

    if (TOMORROW_TOKENS.has(lower)) {
      dueDate = addDaysToKey(todayKey(), 1)
      return
    }

    const plusMatch = lower.match(/^\+(\d{1,3})d?$/)
    if (plusMatch) {
      dueDate = addDaysToKey(todayKey(), Number(plusMatch[1]))
      return
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(token) && isValidDateKey(token)) {
      dueDate = token
      return
    }

    const timeMatch = token.replace(/^@/, '').match(/^([01]?\d|2[0-3]):([0-5]\d)$/)
    if (timeMatch) {
      dueTime = `${padNumber(Number(timeMatch[1]))}:${timeMatch[2]}`
      return
    }

    titleWords.push(token)
  })

  if (!dueDate) {
    if (defaultSmartFilter === 'today' || dueTime) dueDate = todayKey()
    else if (defaultSmartFilter === 'tomorrow') dueDate = addDaysToKey(todayKey(), 1)
  }

  return {
    title: titleWords.join(' ').trim(),
    tags: normalizeTagList(tags),
    priority,
    dueDate,
    dueTime,
    repeat
  }
}

/* ---------- Smart List Filtering ---------- */

const matchesSmartList = (task, smartList) => {
  const today = todayKey()
  const tomorrow = addDaysToKey(today, 1)
  const next7 = addDaysToKey(today, 7)

  if (smartList === 'completed') return task.status === 'completed'
  if (smartList === 'today') return task.status !== 'completed' && task.dueDate === today
  if (smartList === 'tomorrow') return task.status !== 'completed' && task.dueDate === tomorrow
  if (smartList === 'week') return task.status !== 'completed' && Boolean(task.dueDate) && task.dueDate >= today && task.dueDate <= next7
  if (smartList === 'overdue') return task.status !== 'completed' && Boolean(task.dueDate) && task.dueDate < today
  return true
}

/* ---------- Eisenhower Matrix Classification ---------- */

const isTaskUrgent = (task) => {
  if (!task.dueDate) return false
  return task.dueDate <= addDaysToKey(todayKey(), 1)
}

const isTaskImportant = (task) => task.priority === 'high' || task.priority === 'medium'

const getEisenhowerQuadrant = (task) => {
  const urgent = isTaskUrgent(task)
  const important = isTaskImportant(task)
  if (urgent && important) return 'q1'
  if (!urgent && important) return 'q2'
  if (urgent && !important) return 'q3'
  return 'q4'
}

const groupTasksByEisenhower = (tasks) => {
  const groups = { q1: [], q2: [], q3: [], q4: [] }
  tasks
    .filter((task) => task.status !== 'completed')
    .forEach((task) => {
      groups[getEisenhowerQuadrant(task)].push(task)
    })
  return groups
}

const moveTaskToQuadrant = (userId, taskId, quadrant) => {
  const task = getTask(userId, taskId)
  if (!task) return null
  const today = todayKey()
  const futureDate = addDaysToKey(today, 3)
  let nextPriority = task.priority
  let nextDueDate = task.dueDate

  if (quadrant === 'q1') {
    nextPriority = 'high'
    if (!isTaskUrgent(task)) nextDueDate = today
  } else if (quadrant === 'q2') {
    nextPriority = task.priority === 'low' ? 'medium' : task.priority
    if (isTaskUrgent(task)) nextDueDate = futureDate
  } else if (quadrant === 'q3') {
    nextPriority = 'low'
    if (!isTaskUrgent(task)) nextDueDate = today
  } else if (quadrant === 'q4') {
    nextPriority = 'low'
    if (isTaskUrgent(task)) nextDueDate = null
  }

  return saveTask(userId, task.id, {
    ...task,
    priority: nextPriority,
    dueDate: nextDueDate
  })
}

/* ---------- Task Reminders (Browser Notification + In-App Callback) ---------- */

const canUseBrowserNotifications = () => typeof window !== 'undefined' && 'Notification' in window

const getNotificationPermissionState = () => canUseBrowserNotifications() ? Notification.permission : 'unsupported'

const requestBrowserNotifications = async () => {
  if (!canUseBrowserNotifications()) return 'unsupported'
  return Notification.requestPermission()
}

let reminderTimerId = null

const getHabitRemindedSet = (today) => {
  try {
    const raw = sessionStorage.getItem(`studyflow-habit-reminded-${today}`)
    return new Set(raw ? JSON.parse(raw) : [])
  } catch (_) {
    return new Set()
  }
}

const markHabitReminderFired = (today, key) => {
  try {
    const set = getHabitRemindedSet(today)
    set.add(key)
    sessionStorage.setItem(`studyflow-habit-reminded-${today}`, JSON.stringify([...set]))
  } catch (_) {}
}

const checkDueReminders = (onReminder) => {
  const user = getCurrentUser()
  if (!user) return
  const today = todayKey()
  const nowTime = currentTimeHHMM()

  getTasks(user.id).forEach((task) => {
    if (task.status === 'completed' || !task.dueDate || !task.dueTime || task.remindedAt) return
    if (task.dueDate === today && task.dueTime <= nowTime) {
      markTaskReminded(user.id, task.id)
      if (canUseBrowserNotifications() && Notification.permission === 'granted') {
        try {
          new Notification('StudyFlow', { body: `⏰ ${task.title} (${task.dueTime})` })
        } catch (_) {}
      }
      if (onReminder) onReminder({ kind: 'task', title: task.title, time: task.dueTime })
    }
  })

  // Check scheduled habits with reminder times for today
  const firedHabits = getHabitRemindedSet(today)
  getHabits(user.id).forEach((habit) => {
    const clean = ensureHabitDefaults(habit)
    if (!clean.reminders.length || !isHabitScheduledOnDate(clean, today)) return
    if ((clean.checkins || []).includes(today)) return
    clean.reminders.forEach((time) => {
      const fireKey = `${clean.id}:${time}`
      if (firedHabits.has(fireKey)) return
      if (time <= nowTime) {
        markHabitReminderFired(today, fireKey)
        if (canUseBrowserNotifications() && Notification.permission === 'granted') {
          try {
            new Notification('StudyFlow', { body: `${clean.icon} ${clean.name} (${time})` })
          } catch (_) {}
        }
        if (typeof playCompletionChime === 'function') playCompletionChime()
        if (onReminder) onReminder({ kind: 'habit', icon: clean.icon, title: clean.name, time })
      }
    })
  })
}

const startReminderWatcher = (onReminder) => {
  if (reminderTimerId) clearInterval(reminderTimerId)
  checkDueReminders(onReminder)
  reminderTimerId = setInterval(() => checkDueReminders(onReminder), 25000)
}
