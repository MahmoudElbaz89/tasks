// Hash router, rendering, i18n, TickTick interactions (Quick-Add, Kanban, Matrix, Pomodoro, Habits) & GitHub Sync

const appRoot = document.getElementById('app')
const VIEW_MODE_KEY = 'studyflow-tasks-view'

let pendingFlashes = []
let isSyncBusy = false
let draggedKanbanTaskId = 0
let wakePanelExpanded = false
let historyCategoryFilter = 'all'

const taskFilterState = {
  search: '',
  status: 'all',
  smartList: 'all',
  tag: '',
  viewMode: localStorage.getItem(VIEW_MODE_KEY) === 'kanban' ? 'kanban' : 'list'
}

const flash = (type, message) => {
  pendingFlashes.push({ type, message })
}

const consumeFlashes = () => {
  const items = pendingFlashes
  pendingFlashes = []
  return items
}

const showLiveToast = (type, message) => {
  const mainArea = document.querySelector('.main-area')
  const topbar = document.querySelector('.topbar')
  if (!mainArea || !topbar) {
    flash(type, message)
    return
  }
  const wrapper = document.createElement('div')
  wrapper.innerHTML = renderToast({ type, message }, true)
  const toastEl = wrapper.firstElementChild
  if (toastEl) topbar.insertAdjacentElement('afterend', toastEl)
}

const navigate = (hash) => {
  if (location.hash === hash) {
    renderRoute()
    return
  }
  location.hash = hash
}

const parseHash = () => {
  const [path, queryString = ''] = location.hash.replace(/^#/, '').split('?')
  const segments = path.split('/').filter(Boolean)
  return { segments, query: new URLSearchParams(queryString) }
}

/* ---------- Theme, Language & Mobile Menu ---------- */

const applyTheme = (theme) => {
  document.documentElement.dataset.theme = theme
  const modeText = theme === 'dark' ? t('darkMode') : t('lightMode')
  document.querySelectorAll('[data-theme-label]').forEach((label) => { label.textContent = modeText })
  document.querySelectorAll('[data-theme-icon]').forEach((icon) => { icon.textContent = theme === 'dark' ? '☾' : '☼' })
  document.querySelectorAll('[data-action="toggle-theme"]').forEach((button) => {
    button.setAttribute('aria-label', t('switchThemeAria', { theme: modeText }))
  })
}

const handleThemeToggle = () => {
  const nextTheme = isDarkTheme() ? 'light' : 'dark'
  applyTheme(nextTheme)
  try { localStorage.setItem('studyflow-theme', nextTheme) } catch (_) {}
}

const handleLanguageToggle = () => {
  const nextLang = getLang() === 'ar' ? 'en' : 'ar'
  applyLanguage(nextLang)
  renderRoute()
}

const openMenu = () => {
  document.getElementById('sidebar')?.classList.add('sidebar-open')
  document.getElementById('mobileScrim')?.classList.add('scrim-visible')
}

const closeMenu = () => {
  document.getElementById('sidebar')?.classList.remove('sidebar-open')
  document.getElementById('mobileScrim')?.classList.remove('scrim-visible')
}

/* ---------- Post-render enhancements ---------- */

const animateProgressBars = () => {
  document.querySelectorAll('[data-progress]').forEach((bar) => {
    const target = Math.max(0, Math.min(100, Number(bar.dataset.progress) || 0))
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = `${target}%` }))
  })
}

const staggerReveals = () => {
  document.querySelectorAll('.reveal').forEach((element, index) => {
    element.style.animationDelay = `${Math.min(index * 45, 240)}ms`
  })
}

const filterTaskRows = () => {
  const rows = [...document.querySelectorAll('[data-task-row]')]
  if (rows.length === 0) return
  const query = taskFilterState.search.toLowerCase().trim()
  rows.forEach((row) => {
    const matchesText = row.textContent.toLowerCase().includes(query)
    const matchesStatus = taskFilterState.status === 'all' || row.dataset.status === taskFilterState.status
    row.hidden = !(matchesText && matchesStatus)
  })
  const emptyMessage = document.getElementById('filterEmpty')
  if (emptyMessage) emptyMessage.hidden = rows.some((row) => !row.hidden)
}

const showFormErrors = (errors) => {
  const container = document.querySelector('[data-form-errors]')
  if (!container) return
  container.innerHTML = renderErrorToasts(errors)
  if (errors.length > 0) container.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const markRequiredFields = (form) => {
  const emptyFields = [...form.querySelectorAll('[required]')].filter((field) => !String(field.value || '').trim())
  form.querySelectorAll('[required]').forEach((field) => field.classList.toggle('input-invalid', emptyFields.includes(field)))
  emptyFields[0]?.focus()
  return emptyFields.length === 0
}

/* ---------- Rendering ---------- */

const renderPage = ({ html, title, preserveScroll = false }) => {
  const prevScroll = window.scrollY
  document.title = `${title} · StudyFlow`
  appRoot.innerHTML = html
  window.scrollTo(0, preserveScroll ? prevScroll : 0)
  staggerReveals()
  animateProgressBars()
  filterTaskRows()
  updatePomoDomElements()
}

const renderAppPage = (user, { pageTitle, activePage, content }, preserveScroll = false) => renderPage({
  title: pageTitle,
  html: renderShell({ user, pageTitle, activePage, flashes: consumeFlashes(), content }),
  preserveScroll
})

const resolveRoute = (user, segments, query) => {
  const [section, idSegment, mode] = segments
  const recordId = Number(idSegment) || 0

  if (section === 'tasks') {
    if (idSegment === 'new') return { pageTitle: t('addTaskPageTitle'), activePage: 'tasks', content: renderTaskForm(user, null) }
    if (recordId && mode === 'edit') {
      const task = getTask(user.id, recordId)
      if (!task) return { redirect: '#/tasks', error: t('errTaskNotFound') }
      return { pageTitle: t('editTaskPageTitle'), activePage: 'tasks', content: renderTaskForm(user, task) }
    }
    const status = query.get('status')
    if (['all', 'pending', 'in_progress', 'completed'].includes(status)) taskFilterState.status = status
    const subjectFilterId = Number(query.get('subject_id')) || 0
    return { pageTitle: t('navTasks'), activePage: 'tasks', content: renderTasksPage(user, { subjectFilterId, ...taskFilterState }) }
  }

  if (section === 'matrix') {
    return { pageTitle: t('navMatrix'), activePage: 'matrix', content: renderMatrixPage(user) }
  }

  if (section === 'summary') {
    return { pageTitle: t('navSummary'), activePage: 'summary', content: renderSummaryPage(user, wakePanelExpanded) }
  }

  if (section === 'history') {
    const requestedDate = query.get('date') || todayKey()
    const dateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey()
    return { pageTitle: t('navHistory'), activePage: 'history', content: renderHistoryPage(user, dateKey, historyCategoryFilter) }
  }

  if (section === 'pomodoro') {
    return { pageTitle: t('navPomodoro'), activePage: 'pomodoro', content: renderPomodoroPage(user) }
  }

  if (section === 'habits') {
    if (idSegment === 'new') return { pageTitle: t('addHabitBtn'), activePage: 'habits', content: renderHabitForm(null) }
    if (recordId && mode === 'edit') {
      const habit = getHabit(user.id, recordId)
      if (!habit) return { redirect: '#/habits', error: t('errHabitNotFound') }
      return { pageTitle: t('editHabitHeading'), activePage: 'habits', content: renderHabitForm(habit) }
    }
    return { pageTitle: t('navHabits'), activePage: 'habits', content: renderHabitsPage(user) }
  }

  if (section === 'subjects') {
    if (idSegment === 'new') return { pageTitle: t('addSubjectPageTitle'), activePage: 'subjects', content: renderSubjectForm(null) }
    if (recordId && mode === 'edit') {
      const subject = getSubject(user.id, recordId)
      if (!subject) return { redirect: '#/subjects', error: t('errSubjectNotFound') }
      return { pageTitle: t('editSubjectPageTitle'), activePage: 'subjects', content: renderSubjectForm(subject) }
    }
    return { pageTitle: t('navSubjects'), activePage: 'subjects', content: renderSubjectsPage(user) }
  }

  if (section === 'calendar') {
    const requestedMonth = query.get('month') || ''
    const monthKey = /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : todayKey().slice(0, 7)
    return { pageTitle: t('navCalendar'), activePage: 'calendar', content: renderCalendar(user, monthKey) }
  }

  if (section === 'data') {
    const pairParam = query.get('pair')
    if (pairParam) {
      const decoded = decodePairingParam(pairParam)
      history.replaceState(null, '', '#/data')
      if (decoded) {
        setTimeout(async () => {
          const outcome = await connectFirebaseWithCode(decoded)
          if (outcome.ok) flash('success', t('msgFirebasePaired'))
          else if (outcome.reason === 'rules_blocked') flash('error', t('errRulesStillLocked'))
          renderRoute(true)
        }, 0)
      }
    }
    if (getCachedCloudBackups().length === 0 && navigator.onLine && loadFirebaseConfig().roomId) {
      fetchCloudBackupsList().then((list) => {
        if (list.length > 0 && location.hash.startsWith('#/data')) renderRoute(true)
      })
    }
    return { pageTitle: t('navData'), activePage: 'data', content: renderDataPage(user, isSyncBusy) }
  }

  if (section === 'dashboard') return { pageTitle: t('navDashboard'), activePage: 'dashboard', content: renderDashboard(user) }

  return { redirect: '#/dashboard' }
}

const renderRoute = (preserveScroll = false) => {
  const { segments, query } = parseHash()
  const user = getCurrentUser()
  const result = resolveRoute(user, segments, query)
  if (result.redirect) {
    if (result.error) flash('error', result.error)
    navigate(result.redirect)
    return
  }
  renderAppPage(user, result, Boolean(preserveScroll === true))
}

/* ---------- Form submissions ---------- */

const readField = (form, fieldName) => form.elements.namedItem(fieldName)?.value ?? ''

const handleQuickTaskSubmit = (form, user) => {
  const title = readField(form, 'quick_task_input').trim()
  if (title.length < 2 || title.length > 180) {
    flash('error', t('errTaskTitleLen'))
    renderRoute(true)
    return
  }
  const rawDate = readField(form, 'quick_due_date').trim()
  const rawTime = readField(form, 'quick_due_time').trim()
  const repeat = readField(form, 'quick_repeat') || 'none'
  const priority = readField(form, 'quick_priority') || 'medium'

  let dueDate = rawDate && isValidDateKey(rawDate) ? rawDate : null
  const dueTime = rawTime && isValidTimeKey(rawTime) ? rawTime : null
  if (!dueDate) {
    if (dueTime || taskFilterState.smartList === 'today') dueDate = todayKey()
    else if (taskFilterState.smartList === 'tomorrow') dueDate = addDaysToKey(todayKey(), 1)
  }

  const { query } = parseHash()
  const activeSubjectId = Number(query.get('subject_id')) || null
  const inheritedTags = taskFilterState.tag ? [taskFilterState.tag] : []

  const saved = saveTask(user.id, 0, {
    title,
    description: '',
    subjectId: activeSubjectId && getSubject(user.id, activeSubjectId) ? activeSubjectId : null,
    dueDate,
    dueTime,
    priority,
    repeat,
    tags: inheritedTags,
    status: 'pending',
    pinned: false,
    subtasks: []
  })
  if (form.elements.namedItem('quick_add_gcal')?.checked && saved) {
    window.open(buildGoogleCalendarTaskUrl(saved), '_blank', 'noopener,noreferrer')
  }
  flash('success', t('msgTaskAdded'))
  renderRoute(true)
}

const collectSubtasksFromForm = (form) => [...form.querySelectorAll('[data-subtask-edit-row]')]
  .map((row, index) => ({
    id: index + 1,
    title: String(row.querySelector('[data-subtask-title]')?.value || '').trim(),
    done: Boolean(row.querySelector('[data-subtask-done]')?.checked)
  }))
  .filter((item) => item.title.length > 0)

const handleTaskSubmit = (form, user) => {
  const taskId = Number(form.dataset.id) || 0
  const title = readField(form, 'title').trim()
  const description = readField(form, 'description').trim()
  const subjectId = Number(readField(form, 'subject_id')) || null
  const dueDate = readField(form, 'due_date')
  const dueTime = readField(form, 'due_time')
  const priority = readField(form, 'priority')
  const status = readField(form, 'status') || 'pending'
  const repeat = readField(form, 'repeat') || 'none'
  const tags = normalizeTagList(readField(form, 'tags'))
  const pinned = Boolean(form.elements.namedItem('pinned')?.checked)
  const subtasks = collectSubtasksFromForm(form)
  const errors = []

  if (title.length < 2 || title.length > 180) errors.push(t('errTaskTitleLen'))
  if (description.length > 2000) errors.push(t('errTaskDescLen'))
  if (!['low', 'medium', 'high'].includes(priority)) errors.push(t('errTaskPriority'))
  if (subjectId && !getSubject(user.id, subjectId)) errors.push(t('errTaskSubject'))
  if (dueDate !== '' && !isValidDateKey(dueDate)) errors.push(t('errTaskDeadline'))
  if (errors.length > 0) {
    showFormErrors(errors)
    return
  }

  const effectiveDueDate = dueDate || (dueTime ? todayKey() : null)
  const saved = saveTask(user.id, taskId, {
    title,
    description,
    subjectId,
    dueDate: effectiveDueDate,
    dueTime: dueTime || null,
    priority,
    status,
    repeat,
    tags,
    pinned,
    subtasks
  })
  if (form.elements.namedItem('add_to_gcal')?.checked && saved) {
    window.open(buildGoogleCalendarTaskUrl(saved), '_blank', 'noopener,noreferrer')
  }
  flash('success', taskId ? t('msgTaskUpdated') : t('msgTaskAdded'))
  navigate('#/tasks')
}

const handleSubjectSubmit = (form, user) => {
  const subjectId = Number(form.dataset.id) || 0
  const name = readField(form, 'name').trim()
  const description = readField(form, 'description').trim()
  const color = /^#[0-9a-fA-F]{6}$/.test(readField(form, 'color')) ? readField(form, 'color') : SUBJECT_DEFAULT_COLOR
  const errors = []

  if (name.length < 2 || name.length > 100) errors.push(t('errSubjectNameLen'))
  if (description.length > 500) errors.push(t('errSubjectDescLen'))
  if (errors.length > 0) {
    showFormErrors(errors)
    return
  }

  saveSubject(user.id, subjectId, { name, description, color })
  flash('success', subjectId ? t('msgSubjectUpdated') : t('msgSubjectCreated'))
  navigate('#/subjects')
}

const handleHabitSubmit = (form, user) => {
  const habitId = Number(form.dataset.id) || 0
  const name = readField(form, 'habit_name').trim()
  const icon = readField(form, 'habit_icon').trim() || '🔥'
  const color = readField(form, 'habit_color') || SUBJECT_DEFAULT_COLOR
  const frequencyType = readField(form, 'habit_freq_type') || 'daily'
  const rawDays = readField(form, 'habit_days').split(',').filter(Boolean).map(Number)
  const targetPerWeek = Number(readField(form, 'habit_target')) || 7
  const intervalDays = Number(readField(form, 'habit_interval')) || 2
  const goalType = readField(form, 'habit_goal_type') || 'all'
  const goalAmount = Number(readField(form, 'habit_goal_amount')) || 1
  const goalUnit = readField(form, 'habit_goal_unit').trim()
  const durationMinutes = Math.max(0, Math.min(480, Number(readField(form, 'habit_duration_min')) || 0))
  const startDate = readField(form, 'habit_start_date') || todayKey()
  const rawGoalDays = readField(form, 'habit_goal_days') || 'forever'
  const goalDays = rawGoalDays === 'forever' ? 'forever' : Number(rawGoalDays)
  const section = readField(form, 'habit_section') || 'others'
  const autoLogPopup = Boolean(form.elements.namedItem('habit_auto_log')?.checked)
  const reminders = [...form.querySelectorAll('[data-habit-reminder-time]')]
    .map((input) => String(input.value || '').trim())
    .filter((val) => isValidTimeKey(val))

  if (name.length < 2 || name.length > 80) {
    showFormErrors([t('errHabitNameLen')])
    return
  }

  saveHabit(user.id, habitId, {
    name,
    icon,
    color,
    frequencyType,
    daysOfWeek: rawDays,
    targetPerWeek,
    intervalDays,
    goalType,
    goalAmount,
    goalUnit,
    durationMinutes,
    startDate,
    goalDays,
    section,
    reminders,
    autoLogPopup
  })
  flash('success', habitId ? t('msgHabitUpdated') : t('msgHabitCreated'))
  navigate('#/habits')
}

const handleEveningNoteSubmit = (form) => {
  const note = readField(form, 'evening_note')
  saveEveningNote(todayKey(), note)
  flash('success', t('msgEveningNoteSaved'))
  renderRoute(true)
}

const handleWakeTimeSubmit = (form) => {
  const wakeTime = readField(form, 'wake_time_input').trim()
  const saved = setWakeUpTime(todayKey(), wakeTime)
  if (!saved) return
  wakePanelExpanded = true
  flash('success', t('msgWakeRecorded', { time: saved.wakeTime }))
  renderRoute(true)
}

const handlePomoSettingsSubmit = (form) => {
  savePomoSettings({
    focusMin: Number(readField(form, 'focus_min')),
    shortBreakMin: Number(readField(form, 'short_min')),
    longBreakMin: Number(readField(form, 'long_min')),
    dailyGoalMin: Number(readField(form, 'daily_goal_min'))
  })
  syncPomoToSettings()
  flash('success', t('msgPomoSaved'))
  renderRoute(true)
}

const handleManualFocusSubmit = (form, user) => {
  const minutes = Math.max(1, Math.min(720, Math.round(Number(readField(form, 'manual_focus_min')) || 0)))
  const rawDate = readField(form, 'manual_focus_date').trim()
  const dateKey = isValidDateKey(rawDate) ? rawDate : todayKey()
  const taskId = Number(readField(form, 'manual_focus_task')) || null
  recordFocusSession(user.id, { taskId, durationMinutes: minutes, mode: 'manual', dateKey })
  flash('success', t('msgManualFocusLogged', { minutes }))
  renderRoute(true)
}

const handleFirebaseSyncSubmit = async (form) => {
  if (isSyncBusy) return
  const syncCode = readField(form, 'sync_code').trim()
  const dbUrl = readField(form, 'firebase_url').trim() || DEFAULT_FIREBASE_DB_URL

  if (syncCode.length < 4) {
    showFormErrors([t('errSyncCodeShort')])
    return
  }

  isSyncBusy = true
  renderRoute(true)
  try {
    const outcome = await connectFirebaseWithCode({ syncCode, dbUrl })
    if (outcome.ok) {
      flash('success', t('msgFirebaseConnected'))
    } else if (outcome.reason === 'rules_blocked') {
      flash('error', t('errRulesStillLocked'))
    } else if (outcome.reason !== 'offline') {
      flash('error', `${t('syncBadgeError')}: ${outcome.reason || ''}`)
    }
  } finally {
    isSyncBusy = false
    renderRoute(true)
  }
}

const handleProfileSubmit = (form) => {
  const name = readField(form, 'profile_name').trim()
  if (name.length < 2 || name.length > 80) {
    showFormErrors([t('errProfileNameLen')])
    return
  }
  updateProfileName(name)
  flash('success', t('msgProfileSaved'))
  renderRoute(true)
}

const handleCopyHabitDateSubmit = (form, user) => {
  const habitId = Number(form.dataset.id)
  const targetDate = readField(form, 'copy_target_date').trim()
  if (!isValidDateKey(targetDate)) {
    flash('error', t('errInvalidDate'))
    renderRoute(true)
    return
  }
  const habit = copyHabitToDate(user.id, habitId, targetDate)
  if (!habit) return
  flash('success', t('msgHabitCopiedToDate', { name: habit.name, date: targetDate }))
  renderRoute(true)
}

const FORM_HANDLERS = {
  'quick-task': handleQuickTaskSubmit,
  task: handleTaskSubmit,
  subject: handleSubjectSubmit,
  habit: handleHabitSubmit,
  'copy-habit-date': handleCopyHabitDateSubmit,
  'evening-note': handleEveningNoteSubmit,
  'wake-time': handleWakeTimeSubmit,
  'pomo-settings': handlePomoSettingsSubmit,
  'manual-focus': handleManualFocusSubmit,
  'firebase-sync': handleFirebaseSyncSubmit,
  profile: handleProfileSubmit
}

const handleSubmit = (event) => {
  const form = event.target.closest('form[data-form]')
  if (!form) return
  event.preventDefault()
  if (!markRequiredFields(form)) return

  const handler = FORM_HANDLERS[form.dataset.form]
  if (!handler) return
  handler(form, getCurrentUser())
}

/* ---------- Sync & Backup Actions ---------- */

const copyTextToClipboard = async (text) => {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch (_) {}
  }
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try { document.execCommand('copy') } catch (_) {}
  area.remove()
  return true
}

const handleCopyFirebaseRules = async () => {
  await copyTextToClipboard(FIREBASE_RULES_SNIPPET)
  showLiveToast('success', t('msgRulesCopied'))
}

const handleCopyPairLink = async () => {
  const link = createPairingLink()
  if (!link) return
  await copyTextToClipboard(link)
  showLiveToast('success', t('msgPairLinkCopied'))
}

const handleToggleSyncCodeVis = () => {
  const input = document.getElementById('sync_code')
  if (!input) return
  input.type = input.type === 'password' ? 'text' : 'password'
}

const handleFirebaseSyncNow = async () => {
  if (isSyncBusy) return
  isSyncBusy = true
  renderRoute(true)
  try {
    const outcome = await forcePullFromFirebase()
    if (outcome.ok) flash('success', t('msgPulledFromDb'))
    else if (outcome.reason === 'rules_blocked') flash('error', t('errRulesStillLocked'))
  } finally {
    isSyncBusy = false
    renderRoute(true)
  }
}

const handleFirebaseDisconnect = () => {
  clearFirebaseConfig()
  flash('success', t('msgFirebaseDisconnected'))
  renderRoute(true)
}

const handleSaveCloudBackupNow = async () => {
  if (isSyncBusy) return
  isSyncBusy = true
  renderRoute(true)
  try {
    const res = await saveDailyCloudBackup(true)
    await fetchCloudBackupsList()
    if (res.ok) flash('success', t('msgCloudBackupSaved', { date: res.dateKey || todayKey() }))
  } finally {
    isSyncBusy = false
    renderRoute(true)
  }
}

const handleRefreshCloudBackups = async () => {
  if (isSyncBusy) return
  isSyncBusy = true
  renderRoute(true)
  try {
    await fetchCloudBackupsList()
  } finally {
    isSyncBusy = false
    renderRoute(true)
  }
}

const handleRestoreCloudBackup = async (element) => {
  if (isSyncBusy) return
  const dateKey = element.dataset.date || ''
  isSyncBusy = true
  renderRoute(true)
  try {
    const res = await restoreCloudBackupByDate(dateKey)
    if (res.ok) flash('success', t('msgBackupRestored', { subjects: res.subjectsCount, tasks: res.tasksCount }))
    else flash('error', t('errInvalidBackup'))
  } finally {
    isSyncBusy = false
    renderRoute(true)
  }
}

const handleRestoreLocalSnapshot = (element) => {
  const snapshotId = element.dataset.id || ''
  const res = restoreLocalSafetySnapshot(snapshotId)
  if (res.ok) flash('success', t('msgBackupRestored', { subjects: res.subjectsCount, tasks: res.tasksCount }))
  else flash('error', t('errInvalidBackup'))
  renderRoute(true)
}

const handleExportJson = () => {
  downloadJsonBackup()
  flash('success', t('msgExported'))
  renderRoute(true)
}

const handleExportIcs = (options) => {
  const result = downloadIcsFile(getCurrentUser(), options)
  if (!result.ok) {
    showLiveToast('error', t('errIcsEmpty'))
    return
  }
  showLiveToast('success', t('msgIcsExported', { count: result.count }))
}

const handleExportAllIcs = () => handleExportIcs({ includeHabits: true, includeTasks: true })
const handleExportHabitsIcs = () => handleExportIcs({ includeHabits: true, includeTasks: false })
const handleExportSingleHabitIcs = (element) => handleExportIcs({
  includeHabits: true,
  includeTasks: false,
  singleHabitId: Number(element.dataset.id) || 0
})

const handleTriggerImportJson = () => {
  document.getElementById('backup_file_input')?.click()
}

const handleBackupFileSelected = async (fileInput) => {
  const file = fileInput.files?.[0]
  if (!file) return
  try {
    const result = await readJsonBackupFile(file, getPreferredImportMode())
    if (!result.ok) {
      flash('error', t('errInvalidBackup'))
    } else {
      flash('success', t('msgImported', { subjects: result.subjectsCount, tasks: result.tasksCount }))
    }
  } catch (_) {
    flash('error', t('errInvalidBackup'))
  } finally {
    fileInput.value = ''
    renderRoute(true)
  }
}

/* ---------- Task, Subtask, Kanban, Pomodoro & Habit Actions ---------- */

const handleToggleTask = (user, taskId) => {
  const outcome = toggleTaskStatus(user.id, taskId)
  if (!outcome) {
    flash('error', t('errTaskNotFound'))
  } else if (outcome.spawned) {
    flash('success', t('msgRecurringSpawned', { date: outcome.spawned.dueDate }))
  } else {
    flash('success', outcome.task.status === 'completed' ? t('msgTaskCompleted') : t('msgTaskPending'))
  }
  renderRoute(true)
}

const handlePinTask = (user, taskId) => {
  const task = toggleTaskPin(user.id, taskId)
  if (!task) return
  flash('success', task.pinned ? t('msgTaskPinned') : t('msgTaskUnpinned'))
  renderRoute(true)
}

const handleFocusOnTask = (user, taskId) => {
  const task = getTask(user.id, taskId)
  if (!task) return
  selectPomodoroTask(task.id)
  if (pomoState.mode !== 'focus' && pomoState.mode !== 'stopwatch') {
    switchPomodoroMode('focus')
  }
  navigate('#/pomodoro')
}

const handleSetTaskStage = (element) => {
  const user = getCurrentUser()
  const taskId = Number(element.dataset.id)
  const stage = element.dataset.stage
  const outcome = setTaskStatus(user.id, taskId, stage)
  if (!outcome) return
  if (outcome.spawned) {
    flash('success', t('msgRecurringSpawned', { date: outcome.spawned.dueDate }))
  } else {
    flash('success', t('msgTaskStageUpdated'))
  }
  renderRoute(true)
}

const handleToggleSubtask = (element) => {
  const user = getCurrentUser()
  const taskId = Number(element.dataset.taskId)
  const subId = Number(element.dataset.subId)
  toggleSubtaskStatus(user.id, taskId, subId)
  renderRoute(true)
}

const handleAddSubtaskRow = () => {
  const builder = document.getElementById('subtaskBuilder')
  if (!builder) return
  const nextIndex = builder.querySelectorAll('[data-subtask-edit-row]').length
  const wrapper = document.createElement('div')
  wrapper.innerHTML = renderSubtaskEditRow({ title: '', done: false }, nextIndex)
  const newRow = wrapper.firstElementChild
  if (newRow) {
    builder.appendChild(newRow)
    newRow.querySelector('[data-subtask-title]')?.focus()
  }
}

const handleRemoveSubtaskRow = (element) => {
  const builder = document.getElementById('subtaskBuilder')
  const row = element.closest('[data-subtask-edit-row]')
  if (!builder || !row) return
  if (builder.querySelectorAll('[data-subtask-edit-row]').length <= 1) {
    const input = row.querySelector('[data-subtask-title]')
    const check = row.querySelector('[data-subtask-done]')
    if (input) input.value = ''
    if (check) check.checked = false
    return
  }
  row.remove()
}

const handleSelectSmartList = (element) => {
  taskFilterState.smartList = element.dataset.smart || 'all'
  renderRoute(true)
}

const handleSelectTag = (element) => {
  const clickedTag = element.dataset.tag || ''
  taskFilterState.tag = taskFilterState.tag.toLowerCase() === clickedTag.toLowerCase() ? '' : clickedTag
  if (!location.hash.startsWith('#/tasks')) navigate('#/tasks')
  else renderRoute(true)
}

const handleSetViewMode = (element) => {
  const mode = element.dataset.view === 'kanban' ? 'kanban' : 'list'
  taskFilterState.viewMode = mode
  try { localStorage.setItem(VIEW_MODE_KEY, mode) } catch (_) {}
  renderRoute(true)
}

const handleEnableNotifications = async () => {
  const result = await requestBrowserNotifications()
  if (result === 'granted') flash('success', t('msgNotificationsGranted'))
  else if (result === 'denied') flash('error', t('errNotificationsDenied'))
  renderRoute(true)
}

const handleDeleteTask = (user, taskId) => {
  deleteTask(user.id, taskId)
  flash('success', t('msgTaskDeleted'))
  renderRoute(true)
}

const handleDeleteSubject = (user, subjectId) => {
  deleteSubject(user.id, subjectId)
  flash('success', t('msgSubjectDeleted'))
  renderRoute(true)
}

const handleToggleHabitDay = (element) => {
  const user = getCurrentUser()
  const habitId = Number(element.dataset.id)
  const dateKey = element.dataset.date
  const outcome = toggleHabitCheckin(user.id, habitId, dateKey)
  if (outcome?.loggedMinutes > 0) {
    flash('success', t('msgHabitStudyLogged', { minutes: outcome.loggedMinutes }))
  }
  if (outcome?.checked && outcome.habit?.autoLogPopup) {
    const existing = outcome.habit.logs?.[dateKey] || ''
    const note = window.prompt(t('habitLogPrompt', { name: outcome.habit.name }), existing)
    if (note !== null) {
      saveHabitLog(user.id, habitId, dateKey, note)
      flash('success', t('habitLogSaved'))
    }
  }
  renderRoute(true)
}

const handleSelectHabitFreq = (element) => {
  const freq = element.dataset.freq || 'daily'
  const hidden = document.getElementById('habit_freq_type')
  if (hidden) hidden.value = freq
  document.querySelectorAll('[data-action="select-habit-freq"]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.freq === freq)
  })
  document.querySelectorAll('[data-freq-pane]').forEach((pane) => {
    pane.hidden = pane.dataset.freqPane !== freq
  })
}

const handleToggleHabitFormDay = (element) => {
  const hidden = document.getElementById('habit_days')
  if (!hidden) return
  const dayIdx = Number(element.dataset.dayIdx)
  const current = new Set(hidden.value.split(',').filter(Boolean).map(Number))
  if (current.has(dayIdx)) {
    if (current.size <= 1) return
    current.delete(dayIdx)
  } else {
    current.add(dayIdx)
  }
  const sorted = [...current].sort((a, b) => a - b)
  hidden.value = sorted.join(',')
  element.classList.toggle('selected', current.has(dayIdx))
  element.setAttribute('aria-pressed', String(current.has(dayIdx)))
}

const handleSelectHabitSection = (element) => {
  const sec = element.dataset.section || 'others'
  const hidden = document.getElementById('habit_section')
  if (hidden) hidden.value = sec
  document.querySelectorAll('[data-action="select-habit-section"]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === sec)
  })
}

const handleAddHabitSection = () => {
  const raw = window.prompt(t('habitAddSectionPrompt'))
  if (!raw || !raw.trim()) return
  const added = addCustomHabitSection(raw)
  if (!added) return
  const container = document.getElementById('habitSectionPills')
  const hidden = document.getElementById('habit_section')
  if (!container || !hidden) return
  let targetBtn = [...container.querySelectorAll('[data-action="select-habit-section"]')].find((b) => b.dataset.section === added)
  if (!targetBtn) {
    targetBtn = document.createElement('button')
    targetBtn.type = 'button'
    targetBtn.className = 'section-pill-btn'
    targetBtn.dataset.action = 'select-habit-section'
    targetBtn.dataset.section = added
    targetBtn.textContent = getHabitSectionLabel(added)
    container.appendChild(targetBtn)
  }
  handleSelectHabitSection(targetBtn)
}

const handleAddHabitReminder = () => {
  const list = document.getElementById('habitReminderList')
  if (!list) return
  const idx = list.querySelectorAll('[data-habit-reminder-row]').length
  const wrapper = document.createElement('div')
  wrapper.innerHTML = renderHabitReminderRow('09:00', idx)
  const row = wrapper.firstElementChild
  if (row) {
    list.appendChild(row)
    row.querySelector('input[type="time"]')?.focus()
  }
  const emptyHint = document.getElementById('habitReminderEmptyHint')
  if (emptyHint) emptyHint.hidden = true
}

const handleRemoveHabitReminder = (element) => {
  const row = element.closest('[data-habit-reminder-row]')
  if (row) row.remove()
  const list = document.getElementById('habitReminderList')
  const emptyHint = document.getElementById('habitReminderEmptyHint')
  if (list && emptyHint) emptyHint.hidden = list.querySelectorAll('[data-habit-reminder-row]').length > 0
}

const handleWakeUpNow = () => {
  const log = recordWakeUpNow(todayKey())
  wakePanelExpanded = true
  flash('success', t('msgWakeRecorded', { time: log.wakeTime }))
  navigate('#/summary')
}

const handleQuickSetDate = (element) => {
  const dateInput = document.getElementById('quick_due_date')
  if (!dateInput) return
  const targetDate = addDaysToKey(todayKey(), Number(element.dataset.offset) || 0)
  const isSame = dateInput.value === targetDate
  dateInput.value = isSame ? '' : targetDate
  document.querySelectorAll('[data-action="quick-set-date"]').forEach((btn) => {
    const btnDate = addDaysToKey(todayKey(), Number(btn.dataset.offset) || 0)
    btn.classList.toggle('active', dateInput.value === btnDate)
  })
}

const handleSelectHistoryCat = (element) => {
  historyCategoryFilter = element.dataset.cat || 'all'
  renderRoute(true)
}

const handleToggleHabitCopy = (element) => {
  const panelKey = element.dataset.panel || ''
  if (!panelKey) return
  const panel = document.querySelector(`[data-copy-habit-panel="${panelKey}"]`)
  if (!panel) return
  panel.hidden = !panel.hidden
  element.setAttribute('aria-expanded', String(!panel.hidden))
  if (!panel.hidden) panel.querySelector('input[type="date"]')?.focus()
}

const handleQuickCopyHabitToday = (user, habitId) => {
  const targetDate = todayKey()
  const habit = copyHabitToDate(user.id, habitId, targetDate)
  if (!habit) return
  flash('success', t('msgHabitCopiedToDate', { name: habit.name, date: targetDate }))
  renderRoute(true)
}

const handleDeleteHabit = (user, habitId) => {
  deleteHabit(user.id, habitId)
  flash('success', t('msgHabitDeleted'))
  renderRoute(true)
}

/* ---------- Pomodoro UI Handlers ---------- */

const handlePomoMode = (element) => {
  switchPomodoroMode(element.dataset.mode)
  renderRoute(true)
}

const handlePomoToggle = () => {
  togglePomodoroRunning()
  renderRoute(true)
}

const handlePomoReset = () => {
  resetPomodoro()
  renderRoute(true)
}

const handlePomoFinish = () => {
  finishPomodoroSession(false)
}

const handlePomoSound = (element) => {
  setAmbientSound(element.dataset.sound)
  renderRoute(true)
}

const handleManualFocusPreset = (element) => {
  const input = document.getElementById('manual_focus_min')
  if (!input) return
  input.value = String(Number(element.dataset.minutes) || 30)
  input.focus()
}

const handleDeleteFocusSession = (user, sessionId) => {
  deleteFocusSession(user.id, sessionId)
  flash('success', t('msgFocusSessionDeleted'))
  renderRoute(true)
}

onPomoComplete(({ prevMode, savedSession }) => {
  if (savedSession) {
    flash('success', t('msgFocusFinished', { minutes: savedSession.durationMinutes }))
  } else if (prevMode === 'short' || prevMode === 'long') {
    flash('success', t('msgBreakFinished'))
  }
  renderRoute(true)
})

/* ---------- Action Dispatch Tables ---------- */

const USER_ACTIONS = {
  'toggle-task': handleToggleTask,
  'pin-task': handlePinTask,
  'focus-task': handleFocusOnTask,
  'delete-task': handleDeleteTask,
  'delete-subject': handleDeleteSubject,
  'delete-habit': handleDeleteHabit,
  'quick-copy-habit-today': handleQuickCopyHabitToday,
  'delete-focus-session': handleDeleteFocusSession
}

const UI_ACTIONS = {
  'toggle-theme': handleThemeToggle,
  'toggle-lang': handleLanguageToggle,
  'open-menu': openMenu,
  'close-menu': closeMenu,
  'dismiss-toast': (element) => element.closest('.toast')?.remove(),
  'copy-firebase-rules': handleCopyFirebaseRules,
  'copy-pair-link': handleCopyPairLink,
  'toggle-sync-code-vis': handleToggleSyncCodeVis,
  'firebase-sync-now': handleFirebaseSyncNow,
  'firebase-disconnect': handleFirebaseDisconnect,
  'save-cloud-backup': handleSaveCloudBackupNow,
  'refresh-cloud-backups': handleRefreshCloudBackups,
  'restore-cloud-backup': handleRestoreCloudBackup,
  'restore-local-snapshot': handleRestoreLocalSnapshot,
  'export-json': handleExportJson,
  'export-all-ics': handleExportAllIcs,
  'export-habits-ics': handleExportHabitsIcs,
  'export-habit-ics': handleExportSingleHabitIcs,
  'trigger-import-json': handleTriggerImportJson,
  'set-task-stage': handleSetTaskStage,
  'toggle-subtask': handleToggleSubtask,
  'add-subtask-row': handleAddSubtaskRow,
  'remove-subtask-row': handleRemoveSubtaskRow,
  'select-smart-list': handleSelectSmartList,
  'select-tag': handleSelectTag,
  'set-view-mode': handleSetViewMode,
  'enable-notifications': handleEnableNotifications,
  'toggle-habit-day': handleToggleHabitDay,
  'toggle-habit-copy': handleToggleHabitCopy,
  'select-habit-freq': handleSelectHabitFreq,
  'toggle-habit-form-day': handleToggleHabitFormDay,
  'select-habit-section': handleSelectHabitSection,
  'add-habit-section': handleAddHabitSection,
  'add-habit-reminder': handleAddHabitReminder,
  'remove-habit-reminder': handleRemoveHabitReminder,
  'wake-up-now': handleWakeUpNow,
  'quick-set-date': handleQuickSetDate,
  'select-history-cat': handleSelectHistoryCat,
  'pomo-mode': handlePomoMode,
  'pomo-toggle': handlePomoToggle,
  'pomo-reset': handlePomoReset,
  'pomo-finish': handlePomoFinish,
  'pomo-sound': handlePomoSound,
  'manual-focus-preset': handleManualFocusPreset
}

const handleClick = (event) => {
  const nav = event.target.closest('.nav-link, .brand')
  if (nav) closeMenu()

  const element = event.target.closest('[data-action]')
  if (!element) return
  const action = element.dataset.action

  if (element.dataset.confirm && !window.confirm(element.dataset.confirm)) {
    event.preventDefault()
    return
  }

  if (UI_ACTIONS[action]) {
    UI_ACTIONS[action](element)
    return
  }

  const userAction = USER_ACTIONS[action]
  if (!userAction) return
  userAction(getCurrentUser(), Number(element.dataset.id))
}

/* ---------- Inputs & Kanban Drag-and-Drop ---------- */

const handleInput = (event) => {
  const field = event.target
  field.classList?.remove('input-invalid')

  if (field.matches('[data-task-search]')) {
    taskFilterState.search = field.value
    filterTaskRows()
  }
  if (field.matches('[data-task-filter]')) {
    taskFilterState.status = field.value
    filterTaskRows()
  }
  if (field.matches('[data-task-tag-filter]') && event.type === 'change') {
    taskFilterState.tag = field.value
    renderRoute(true)
  }
  if (field.matches('[data-matrix-move]') && event.type === 'change') {
    moveTaskToQuadrant(getCurrentUser().id, Number(field.dataset.id), field.value)
    renderRoute(true)
  }
  if (field.matches('[data-pomo-task]') && event.type === 'change') {
    selectPomodoroTask(field.value)
  }
  if (field.matches('[data-pomo-volume]')) {
    setAmbientVolume(field.value)
  }
  if (field.matches('[data-history-date]') && event.type === 'change') {
    if (isValidDateKey(field.value)) navigate(`#/history?date=${field.value}`)
  }
  if (field.matches('[data-habit-goal-type]') && event.type === 'change') {
    const amountRow = document.querySelector('[data-habit-goal-amount-row]')
    if (amountRow) amountRow.hidden = field.value !== 'amount'
  }
  if (field.matches('[data-import-mode]')) {
    setPreferredImportMode(field.value)
  }
  if (field.matches('[data-backup-file]') && event.type === 'change') {
    handleBackupFileSelected(field)
  }
}

const handleKeyDown = (event) => {
  if (event.key === 'Escape') closeMenu()
  if (event.key === 'Enter' && event.target.matches('[data-subtask-title]')) {
    event.preventDefault()
    handleAddSubtaskRow()
  }
}

const handleDragStart = (event) => {
  const card = event.target.closest('[data-kanban-task]')
  if (!card) return
  draggedKanbanTaskId = Number(card.dataset.kanbanTask) || 0
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

const handleDragOver = (event) => {
  const col = event.target.closest('[data-kanban-col]')
  if (!col || !draggedKanbanTaskId) return
  event.preventDefault()
  document.querySelectorAll('.kanban-col.drag-over').forEach((el) => el.classList.remove('drag-over'))
  col.classList.add('drag-over')
}

const handleDragLeave = (event) => {
  const col = event.target.closest('[data-kanban-col]')
  if (col && !col.contains(event.relatedTarget)) col.classList.remove('drag-over')
}

const handleDrop = (event) => {
  const col = event.target.closest('[data-kanban-col]')
  document.querySelectorAll('.kanban-col.drag-over').forEach((el) => el.classList.remove('drag-over'))
  if (!col || !draggedKanbanTaskId) return
  event.preventDefault()
  const nextStage = col.dataset.kanbanCol
  const taskId = draggedKanbanTaskId
  draggedKanbanTaskId = 0
  const outcome = setTaskStatus(getCurrentUser().id, taskId, nextStage)
  if (outcome?.spawned) {
    flash('success', t('msgRecurringSpawned', { date: outcome.spawned.dueDate }))
  }
  renderRoute(true)
}

// Keep multiple open tabs in sync
const handleStorage = (event) => {
  if (event.key === DB_KEY || event.key === FIREBASE_CONFIG_KEY) {
    reloadDb()
    renderRoute(true)
  }
  if (event.key === 'studyflow-theme') applyTheme(event.newValue === 'dark' ? 'dark' : 'light')
  if (event.key === LANG_KEY) {
    applyLanguage(event.newValue === 'ar' ? 'ar' : 'en')
    renderRoute(true)
  }
}

onFirebaseStatusChange(() => {
  const badge = document.querySelector('[data-sync-badge]')
  if (badge) {
    const meta = getSyncBadgeMeta()
    badge.textContent = meta.label
    badge.className = `sync-pill-link ${meta.css}`
  }
  const pill = document.querySelector('[data-data-sync-pill]')
  if (pill) {
    const meta = getSyncBadgeMeta()
    pill.textContent = meta.label
  }
  const sideSub = document.querySelector('[data-sidebar-sync-sub]')
  if (sideSub) {
    const tag = getShortRoomTag()
    sideSub.textContent = tag ? t('syncedRoomSub', { room: tag }) : t('savedOnDevice')
  }
})

onFirebaseOfflineFlush((count) => {
  showLiveToast('success', t('msgOfflineSynced', { count }))
})

onFirebaseRemoteData(() => {
  const active = document.activeElement
  const activeId = active?.id || ''
  const activeVal = typeof active?.value === 'string' ? active.value : null
  renderRoute(true)
  if (activeId && activeVal !== null) {
    const restored = document.getElementById(activeId)
    if (restored) {
      restored.value = activeVal
      restored.focus()
    }
  }
})

document.addEventListener('submit', handleSubmit)
document.addEventListener('click', handleClick)
document.addEventListener('input', handleInput)
document.addEventListener('change', handleInput)
document.addEventListener('keydown', handleKeyDown)
document.addEventListener('dragstart', handleDragStart)
document.addEventListener('dragover', handleDragOver)
document.addEventListener('dragleave', handleDragLeave)
document.addEventListener('drop', handleDrop)
window.addEventListener('hashchange', () => renderRoute(false))
window.addEventListener('storage', handleStorage)

startReminderWatcher((reminder) => {
  if (reminder.kind === 'habit') {
    showLiveToast('success', t('msgHabitReminderDue', { icon: reminder.icon || '⏰', title: reminder.title, time: reminder.time || '' }))
    return
  }
  showLiveToast('success', t('msgReminderDue', { title: reminder.title, time: reminder.time || reminder.dueTime || '' }))
})

setInterval(() => {
  const wakeTime = getWakeLog(todayKey()).wakeTime
  if (!wakeTime) return
  const text = formatAwakeBadgeText(wakeTime)
  document.querySelectorAll('[data-awake-badge]').forEach((el) => { el.textContent = text })
}, 60000)

renderRoute()

/* ---------- Boot: load from Firebase first, then reveal the app ---------- */

const bootLoader = document.getElementById('boot-loader')
const hideBootLoader = () => bootLoader?.remove()

const bootSync = async () => {
  if (!loadFirebaseConfig().syncCode) {
    hideBootLoader()
    return
  }
  const titleEl = bootLoader?.querySelector('[data-boot-title]')
  const subEl = bootLoader?.querySelector('[data-boot-sub]')
  if (titleEl) titleEl.textContent = t('bootLoadingTitle')
  if (subEl) subEl.textContent = t('bootLoadingSub')
  if (bootLoader) bootLoader.hidden = false
  const isFirstLink = !localStorage.getItem(FIREBASE_CONFIG_KEY)
  try {
    await Promise.race([
      startFirebaseLiveSync({ mergeOnFirstLink: isFirstLink }),
      new Promise((resolve) => setTimeout(resolve, 12000))
    ])
  } catch (_) {}
  hideBootLoader()
}
bootSync()

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
  navigator.serviceWorker.register('sw.js?v=6').catch(() => {})
}
