// Hash router, rendering, i18n switching, backup & GitHub Gist sync handlers

const appRoot = document.getElementById('app')

let pendingFlashes = []
let isSyncBusy = false
const taskFilterState = { search: '', status: 'all' }

const flash = (type, message) => {
  pendingFlashes.push({ type, message })
}

const consumeFlashes = () => {
  const items = pendingFlashes
  pendingFlashes = []
  return items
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

const renderPage = ({ html, title }) => {
  document.title = `${title} · StudyFlow`
  appRoot.innerHTML = html
  window.scrollTo(0, 0)
  staggerReveals()
  animateProgressBars()
  filterTaskRows()
}

const renderAppPage = (user, { pageTitle, activePage, content }) => renderPage({
  title: pageTitle,
  html: renderShell({ user, pageTitle, activePage, flashes: consumeFlashes(), content })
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
    if (['all', 'pending', 'completed'].includes(status)) taskFilterState.status = status
    const subjectFilterId = Number(query.get('subject_id')) || 0
    return { pageTitle: t('navTasks'), activePage: 'tasks', content: renderTasksPage(user, { subjectFilterId, ...taskFilterState }) }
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
    return { pageTitle: t('navData'), activePage: 'data', content: renderDataPage(user, isSyncBusy) }
  }

  if (section === 'dashboard') return { pageTitle: t('navDashboard'), activePage: 'dashboard', content: renderDashboard(user) }

  return { redirect: '#/dashboard' }
}

const renderRoute = () => {
  const { segments, query } = parseHash()
  const user = getCurrentUser()
  const result = resolveRoute(user, segments, query)
  if (result.redirect) {
    if (result.error) flash('error', result.error)
    navigate(result.redirect)
    return
  }
  renderAppPage(user, result)
}

/* ---------- Form submissions ---------- */

// namedItem avoids clashes with built-in form properties such as form.name / form.title
const readField = (form, fieldName) => form.elements.namedItem(fieldName)?.value ?? ''

const handleTaskSubmit = (form, user) => {
  const taskId = Number(form.dataset.id) || 0
  const title = readField(form, 'title').trim()
  const description = readField(form, 'description').trim()
  const subjectId = Number(readField(form, 'subject_id')) || null
  const dueDate = readField(form, 'due_date')
  const priority = readField(form, 'priority')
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

  saveTask(user.id, taskId, { title, description, subjectId, dueDate: dueDate || null, priority })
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

const readGistFormFields = (form) => ({
  token: readField(form, 'github_token').trim(),
  gistId: readField(form, 'gist_id').trim(),
  autoSync: Boolean(form.elements.namedItem('auto_sync')?.checked)
})

const handleGistSettingsSubmit = (form) => {
  const { token, gistId, autoSync } = readGistFormFields(form)
  if (!token) {
    showFormErrors([t('errTokenRequired')])
    return
  }
  saveGistConfig({
    token,
    gistId,
    gistUrl: gistId ? `https://gist.github.com/${gistId}` : '',
    autoSync
  })
  flash('success', t('msgGistSaved'))
  renderRoute()
}

const handleProfileSubmit = (form) => {
  const name = readField(form, 'profile_name').trim()
  if (name.length < 2 || name.length > 80) {
    showFormErrors([t('errProfileNameLen')])
    return
  }
  updateProfileName(name)
  flash('success', t('msgProfileSaved'))
  renderRoute()
}

const FORM_HANDLERS = {
  task: handleTaskSubmit,
  subject: handleSubjectSubmit,
  gist: handleGistSettingsSubmit,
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

const translateGistError = (error) => {
  const code = error?.message || ''
  if (code === 'TOKEN_REQUIRED') return t('errTokenRequired')
  if (code === 'NO_BACKUP_FOUND') return t('errGistNoBackupFound')
  if (code === 'INVALID_BACKUP') return t('errInvalidBackup')
  return t('errGistApi', { detail: code || 'Network error' })
}

const captureCurrentGistForm = () => {
  const form = document.querySelector('form[data-form="gist"]')
  if (!form) return loadGistConfig()
  const fields = readGistFormFields(form)
  if (!fields.token) return fields
  return saveGistConfig({
    token: fields.token,
    gistId: fields.gistId,
    autoSync: fields.autoSync
  })
}

const handleGistPush = async () => {
  if (isSyncBusy) return
  const fields = captureCurrentGistForm()
  if (!fields.token) {
    showFormErrors([t('errTokenRequired')])
    return
  }
  isSyncBusy = true
  renderRoute()
  try {
    await pushWorkspaceToGist({ token: fields.token, gistId: fields.gistId })
    flash('success', t('msgGistPushed'))
  } catch (error) {
    flash('error', translateGistError(error))
  } finally {
    isSyncBusy = false
    renderRoute()
  }
}

const handleGistPull = async () => {
  if (isSyncBusy) return
  const fields = captureCurrentGistForm()
  if (!fields.token) {
    showFormErrors([t('errTokenRequired')])
    return
  }
  const mode = getPreferredImportMode()
  isSyncBusy = true
  renderRoute()
  try {
    const result = await pullWorkspaceFromGist({ token: fields.token, gistId: fields.gistId, mode })
    flash('success', t('msgGistPulled', { subjects: result.subjectsCount, tasks: result.tasksCount }))
  } catch (error) {
    flash('error', translateGistError(error))
  } finally {
    isSyncBusy = false
    renderRoute()
  }
}

const handleGistDisconnect = () => {
  clearGistConfig()
  flash('success', t('msgGistDisconnected'))
  renderRoute()
}

const handleExportJson = () => {
  downloadJsonBackup()
  flash('success', t('msgExported'))
  renderRoute()
}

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
    renderRoute()
  }
}

/* ---------- Click actions ---------- */

const handleToggleTask = (user, taskId) => {
  const task = toggleTaskStatus(user.id, taskId)
  if (!task) {
    flash('error', t('errTaskNotFound'))
  } else {
    flash('success', task.status === 'completed' ? t('msgTaskCompleted') : t('msgTaskPending'))
  }
  renderRoute()
}

const handleDeleteTask = (user, taskId) => {
  deleteTask(user.id, taskId)
  flash('success', t('msgTaskDeleted'))
  renderRoute()
}

const handleDeleteSubject = (user, subjectId) => {
  deleteSubject(user.id, subjectId)
  flash('success', t('msgSubjectDeleted'))
  renderRoute()
}

const USER_ACTIONS = {
  'toggle-task': handleToggleTask,
  'delete-task': handleDeleteTask,
  'delete-subject': handleDeleteSubject
}

const UI_ACTIONS = {
  'toggle-theme': handleThemeToggle,
  'toggle-lang': handleLanguageToggle,
  'open-menu': openMenu,
  'close-menu': closeMenu,
  'dismiss-toast': (element) => element.closest('.toast')?.remove(),
  'gist-push': handleGistPush,
  'gist-pull': handleGistPull,
  'gist-disconnect': handleGistDisconnect,
  'export-json': handleExportJson,
  'trigger-import-json': handleTriggerImportJson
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

/* ---------- Inputs ---------- */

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
  if (field.matches('[data-import-mode]')) {
    setPreferredImportMode(field.value)
  }
  if (field.matches('[data-backup-file]') && event.type === 'change') {
    handleBackupFileSelected(field)
  }
}

const handleKeyDown = (event) => {
  if (event.key === 'Escape') closeMenu()
}

// Keep multiple open tabs in sync
const handleStorage = (event) => {
  if (event.key === DB_KEY || event.key === GIST_CONFIG_KEY) {
    reloadDb()
    renderRoute()
  }
  if (event.key === 'studyflow-theme') applyTheme(event.newValue === 'dark' ? 'dark' : 'light')
  if (event.key === LANG_KEY) {
    applyLanguage(event.newValue === 'ar' ? 'ar' : 'en')
    renderRoute()
  }
}

document.addEventListener('submit', handleSubmit)
document.addEventListener('click', handleClick)
document.addEventListener('input', handleInput)
document.addEventListener('change', handleInput)
document.addEventListener('keydown', handleKeyDown)
window.addEventListener('hashchange', renderRoute)
window.addEventListener('storage', handleStorage)

renderRoute()
