// Bilingual HTML templates (English & Arabic RTL) + Data & GitHub Sync page

const SUBJECT_DEFAULT_COLOR = '#6259d9'

const getNavItems = () => [
  { page: 'dashboard', href: '#/dashboard', icon: '⌂', label: t('navDashboard') },
  { page: 'tasks', href: '#/tasks', icon: '☷', label: t('navTasks') },
  { page: 'subjects', href: '#/subjects', icon: '▤', label: t('navSubjects') },
  { page: 'calendar', href: '#/calendar', icon: '▦', label: t('navCalendar') },
  { page: 'data', href: '#/data', icon: '⇅', label: t('navData') }
]

const BRAND_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 8.5 16 4l10 4.5v14L16 27 6 22.5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m11 16 3.2 3.2L21.5 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'

const isDarkTheme = () => document.documentElement.dataset.theme === 'dark'

/* ---------- Sorting helpers ---------- */

const compareByDueThenPriority = (a, b) => {
  if (!a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
}

const compareTaskList = (a, b) => {
  const aCompleted = a.status === 'completed'
  const bCompleted = b.status === 'completed'
  if (aCompleted !== bCompleted) return aCompleted ? 1 : -1
  const byDue = compareByDueThenPriority(a, b)
  if (byDue !== 0) return byDue
  return b.createdAt.localeCompare(a.createdAt)
}

const isTaskOverdue = (task) => task.status === 'pending' && Boolean(task.dueDate) && task.dueDate < todayKey()

/* ---------- Shared pieces ---------- */

const renderLangToggle = () => `<button class="theme-toggle lang-toggle" type="button" data-action="toggle-lang" aria-label="${escapeHtml(t('switchLangAria'))}"><span>🌐</span><span>${escapeHtml(t('switchLangLabel'))}</span></button>`

const renderThemeToggle = () => {
  const dark = isDarkTheme()
  const modeText = dark ? t('darkMode') : t('lightMode')
  return `<button class="theme-toggle" type="button" data-action="toggle-theme" aria-label="${escapeHtml(t('switchThemeAria', { theme: modeText }))}"><span data-theme-icon>${dark ? '☾' : '☼'}</span><span data-theme-label>${escapeHtml(modeText)}</span></button>`
}

const renderToast = ({ type, message }, dismissible = true) => `<div class="toast toast-${escapeHtml(type)}" role="${type === 'error' ? 'alert' : 'status'}"><span>${type === 'success' ? '✓' : '!'}</span>${escapeHtml(message)}${dismissible ? `<button type="button" class="toast-close" data-action="dismiss-toast" aria-label="${escapeHtml(t('dismissNotice'))}">×</button>` : ''}</div>`

const renderToasts = (items, dismissible = true) => items.map((item) => renderToast(item, dismissible)).join('')

const renderErrorToasts = (errors) => renderToasts(errors.map((message) => ({ type: 'error', message })), false)

const renderEmptyState = ({ icon, title, text, action = '' }) => `<div class="empty-state"><div class="empty-illustration">${icon}</div><h3>${title}</h3><p>${text}</p>${action}</div>`

const renderPageHeading = ({ eyebrow, title, text, action = '', reveal = true }) => `<section class="page-heading${reveal ? ' reveal' : ''}"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${text}</p></div>${action}</section>`

const renderPanelHeader = ({ title, subtitle, side = '' }) => `<div class="panel-header"><div><h2 class="panel-title">${title}</h2><p class="panel-subtitle">${subtitle}</p></div>${side}</div>`

const renderAddTaskButton = () => `<a class="btn btn-primary" href="#/tasks/new">＋ ${escapeHtml(t('addTaskBtn'))}</a>`

/* ---------- Layouts ---------- */

const renderShell = ({ user, pageTitle, activePage, flashes, content }) => {
  const navLinks = getNavItems().map((item) => `<a class="nav-link ${item.page === activePage ? 'active' : ''}" href="${item.href}"${item.page === activePage ? ' aria-current="page"' : ''}><span class="nav-icon">${item.icon}</span> ${escapeHtml(item.label)}</a>`).join('')
  const shownName = displayUserName(user)
  const userInitials = escapeHtml(initials(shownName))

  return `
<div class="app-shell">
  <aside class="sidebar" id="sidebar">
    <a class="brand" href="#/dashboard" aria-label="StudyFlow">
      <span class="brand-mark">${BRAND_SVG}</span>
      <span>Study<span class="brand-light">Flow</span><small>${escapeHtml(t('brandTagline'))}</small></span>
    </a>
    <div class="sidebar-label">${escapeHtml(t('workspace'))}</div>
    <nav class="nav-list" aria-label="${escapeHtml(t('workspace'))}">${navLinks}</nav>
    <div class="sidebar-bottom">
      <div class="focus-card">
        <span class="focus-spark">✦</span>
        <strong>${escapeHtml(t('focusTitle'))}</strong>
        <p>${escapeHtml(t('focusBody'))}</p>
      </div>
      <div class="user-card">
        <span class="avatar">${userInitials}</span>
        <span class="user-meta"><strong>${escapeHtml(shownName)}</strong><small>${escapeHtml(t('savedOnDevice'))}</small></span>
      </div>
    </div>
  </aside>
  <main class="main-area">
    <header class="topbar">
      <button class="icon-button mobile-menu" type="button" data-action="open-menu" aria-label="${escapeHtml(t('openNav'))}">☰</button>
      <div class="breadcrumb"><span>${escapeHtml(t('breadcrumbRoot'))}</span><span class="crumb-slash">/</span><strong>${escapeHtml(pageTitle)}</strong></div>
      <div class="topbar-actions">
        ${renderLangToggle()}
        ${renderThemeToggle()}
        <span class="topbar-avatar">${userInitials}</span>
      </div>
    </header>
    ${renderToasts(flashes)}
    <div class="page-content">${content}</div>
    <footer class="page-footer"><span>${escapeHtml(t('footerLeft'))}</span><span>StudyFlow <span class="footer-dot">·</span> ${escapeHtml(t('footerRight'))}</span></footer>
  </main>
</div>
<div class="mobile-scrim" id="mobileScrim" data-action="close-menu"></div>`
}

/* ---------- Dashboard ---------- */

const PROGRESS_CIRCUMFERENCE = 251.2

const renderDashboard = (user) => {
  const tasks = getTasks(user.id)
  const today = todayKey()
  const total = tasks.length
  const completed = tasks.filter((task) => task.status === 'completed').length
  const pendingTasks = tasks.filter((task) => task.status === 'pending')
  const pending = pendingTasks.length
  const overdue = pendingTasks.filter((task) => task.dueDate && task.dueDate < today).length
  const dueToday = pendingTasks.filter((task) => task.dueDate === today).length
  const progress = total ? Math.round(completed / total * 100) : 0

  const nextUp = [...pendingTasks].sort(compareByDueThenPriority).slice(0, 6)
  const deadlines = pendingTasks
    .filter((task) => task.dueDate && task.dueDate >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)

  const progressTitle = total === 0 ? t('progressZeroTitle') : progress === 100 ? t('progressDoneTitle') : t('progressMidTitle')
  const progressText = total === 0 ? t('progressZeroText') : t('progressMidText', { completed, total })

  const statCards = [
    { label: t('statAllTasks'), icon: '☷', value: total, note: t('statAllNote'), noteClass: '' },
    { label: t('statCompleted'), icon: '✓', value: completed, note: t('statCompletedNote', { percent: progress }), noteClass: ' positive' },
    { label: t('statDueToday'), icon: '◷', value: dueToday, note: t('statDueTodayNote'), noteClass: '' },
    { label: t('statOverdue'), icon: '!', value: overdue, note: overdue ? t('statOverdueRestart') : t('statOverdueClear'), noteClass: '' }
  ].map((card) => `<article class="stat-card reveal"><div class="stat-top">${escapeHtml(card.label)} <span class="stat-icon">${card.icon}</span></div><div class="stat-value">${card.value}</div><div class="stat-note${card.noteClass}">${escapeHtml(card.note)}</div></article>`).join('')

  const nextUpHtml = nextUp.length === 0
    ? renderEmptyState({ icon: '✦', title: escapeHtml(t('emptyNextTitle')), text: escapeHtml(t('emptyNextText')), action: `<a class="btn btn-primary" href="#/tasks/new">＋ ${escapeHtml(t('addFirstTaskBtn'))}</a>` })
    : `<div class="task-list">${nextUp.map((task) => `<div class="task-item"><input class="task-check" id="task-check-${task.id}" name="task-check-${task.id}" type="checkbox" data-action="toggle-task" data-id="${task.id}" aria-label="${escapeHtml(t('markTaskCompletedAria', { title: task.title }))}"><div class="task-main"><span class="task-name">${escapeHtml(task.title)}</span><div class="task-meta"><span>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('unassigned'))}</span><span>·</span><span class="pill pill-${task.priority}">${escapeHtml(t('priorityWithWord', { priority: priorityLabel(task.priority) }))}</span></div></div><span class="task-date">${task.dueDate ? escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric' })) : escapeHtml(t('noDeadline'))}</span></div>`).join('')}</div>`

  const deadlinesHtml = deadlines.length === 0
    ? renderEmptyState({ icon: '▦', title: escapeHtml(t('emptyDeadlinesTitle')), text: escapeHtml(t('emptyDeadlinesText')) })
    : deadlines.map((task) => {
      const diff = daysBetween(today, task.dueDate)
      const status = diff === 0 ? t('dueTodayLabel') : diff === 1 ? t('dueTomorrowLabel') : t('dueInDaysLabel', { days: diff })
      return `<div class="deadline-row"><div class="date-block"><strong>${escapeHtml(formatDate(task.dueDate, { day: '2-digit' }))}</strong><small>${escapeHtml(formatDate(task.dueDate, { month: 'short' }))}</small></div><div class="deadline-copy"><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('noSubject'))}</small></div><div class="deadline-status">${escapeHtml(status)}</div></div>`
    }).join('')

  const shownFirstName = firstName(displayUserName(user))

  return `
${renderPageHeading({ eyebrow: `${escapeHtml(t('dashEyebrow'))} <span>✦</span>`, title: escapeHtml(t('dashGreeting', { name: shownFirstName })), text: escapeHtml(t('dashSubtitle')), action: `<a class="btn btn-primary" href="#/tasks/new"><span>＋</span> ${escapeHtml(t('addStudyTask'))}</a>` })}
<section class="stats-grid">${statCards}</section>
<div class="dashboard-grid">
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('progressPanelTitle')), subtitle: escapeHtml(t('progressPanelSub')), side: `<a class="text-link" href="#/tasks">${escapeHtml(t('viewAllTasks'))} ${externalArrow()}</a>` })}
      <div class="progress-layout">
        <svg class="progress-ring" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(t('progressAria', { percent: progress }))}"><circle class="track" cx="50" cy="50" r="40"/><circle class="fill" cx="50" cy="50" r="40" stroke-dasharray="${PROGRESS_CIRCUMFERENCE}" stroke-dashoffset="${PROGRESS_CIRCUMFERENCE - (PROGRESS_CIRCUMFERENCE * progress / 100)}"/><text x="50" y="51">${progress}%</text></svg>
        <div class="progress-copy"><strong>${escapeHtml(progressTitle)}</strong><p>${escapeHtml(progressText)}</p><div class="mini-legend"><span><i class="legend-dot"></i>${escapeHtml(t('completedCount', { count: completed }))}</span><span><i class="legend-dot pending"></i>${escapeHtml(t('pendingCount', { count: pending }))}</span></div></div>
      </div>
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('nextUpTitle')), subtitle: escapeHtml(t('nextUpSub')), side: `<a class="text-link" href="#/tasks">${escapeHtml(t('manageTasks'))} ${externalArrow()}</a>` })}
      ${nextUpHtml}
    </section>
  </div>
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('deadlinesTitle')), subtitle: escapeHtml(t('deadlinesSub')), side: `<a class="text-link" href="#/calendar">${escapeHtml(t('navCalendar'))} ${externalArrow()}</a>` })}
      ${deadlinesHtml}
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('reminderTitle')), subtitle: escapeHtml(t('reminderSub')), side: '<span class="stat-icon">✧</span>' })}
      <p style="color:var(--muted);font-size:12px;margin:0">${escapeHtml(t('reminderBody'))}</p>
      <a class="btn btn-secondary" style="margin-top:16px" href="#/subjects">${escapeHtml(t('organizeSubjects'))} ${forwardArrow()}</a>
    </section>
  </div>
</div>`
}

/* ---------- Tasks ---------- */

const renderTaskRow = (user, task) => {
  const overdue = isTaskOverdue(task)
  const completed = task.status === 'completed'
  const statusClass = completed ? 'pill-completed' : overdue ? 'pill-overdue' : ''
  const statusLabel = completed ? t('statusCompleted') : overdue ? t('statusOverdue') : t('statusPending')
  const toggleLabel = completed ? t('markPending') : t('markCompleted')

  return `<tr data-task-row data-status="${task.status}">
    <td><span class="table-title">${escapeHtml(task.title)}</span>${task.description ? `<span class="table-sub">${escapeHtml(truncate(task.description, 72))}</span>` : ''}</td>
    <td>${escapeHtml(getSubjectName(user.id, task.subjectId) || '—')}</td>
    <td>${task.dueDate ? escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })) : escapeHtml(t('noDeadline'))}${overdue ? `<span class="table-sub" style="color:var(--error)">${escapeHtml(t('statusOverdue'))}</span>` : ''}</td>
    <td><span class="pill pill-${task.priority}">${escapeHtml(priorityLabel(task.priority))}</span></td>
    <td><span class="pill ${statusClass}">${escapeHtml(statusLabel)}</span></td>
    <td><div class="table-actions">
      <button class="icon-action" type="button" data-action="toggle-task" data-id="${task.id}" title="${escapeHtml(toggleLabel)}" aria-label="${escapeHtml(toggleLabel)}">${completed ? '↶' : '✓'}</button>
      <a class="icon-action" href="#/tasks/${task.id}/edit" title="${escapeHtml(t('editTask'))}" aria-label="${escapeHtml(t('editTask'))}">✎</a>
      <button class="icon-action delete" type="button" data-action="delete-task" data-id="${task.id}" title="${escapeHtml(t('deleteTask'))}" aria-label="${escapeHtml(t('deleteTask'))}" data-confirm="${escapeHtml(t('confirmDeleteTask'))}">×</button>
    </div></td>
  </tr>`
}

const renderTasksPage = (user, { subjectFilterId, search, status }) => {
  const subjectFilter = subjectFilterId ? getSubject(user.id, subjectFilterId) : null
  const tasks = getTasks(user.id)
    .filter((task) => !subjectFilter || task.subjectId === subjectFilter.id)
    .sort(compareTaskList)

  const statusOptions = [
    ['all', t('filterAll')],
    ['pending', t('statusPending')],
    ['completed', t('statusCompleted')]
  ].map(([value, label]) => `<option value="${value}"${value === status ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const subjectChip = subjectFilter
    ? `<a class="text-link" href="#/tasks" title="${escapeHtml(t('clearSubjectFilter'))}" aria-label="${escapeHtml(t('clearSubjectFilter'))} ${escapeHtml(subjectFilter.name)}">${escapeHtml(t('subjectChip', { name: subjectFilter.name }))}</a>`
    : ''

  const countLabel = tasks.length === 1 ? t('taskCountOne') : t('taskCountMany', { count: tasks.length })

  const body = tasks.length === 0
    ? renderEmptyState({ icon: '☷', title: escapeHtml(t('emptyTasksTitle')), text: escapeHtml(t('emptyTasksText')), action: `<a class="btn btn-primary" href="#/tasks/new">＋ ${escapeHtml(t('addStudyTask'))}</a>` })
    : `<div class="table-wrap"><table class="data-table"><thead><tr><th>${escapeHtml(t('colTask'))}</th><th>${escapeHtml(t('colSubject'))}</th><th>${escapeHtml(t('colDeadline'))}</th><th>${escapeHtml(t('colPriority'))}</th><th>${escapeHtml(t('colStatus'))}</th><th>${escapeHtml(t('colActions'))}</th></tr></thead><tbody>${tasks.map((task) => renderTaskRow(user, task)).join('')}</tbody></table></div><div class="filter-empty" id="filterEmpty" hidden>${escapeHtml(t('filterEmpty'))}</div>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('tasksEyebrow')), title: escapeHtml(t('tasksTitle')), text: escapeHtml(t('tasksSubtitle')), action: renderAddTaskButton() })}
<section class="panel reveal">
  <div class="toolbar">
    <input class="toolbar-input" id="task-search" name="task-search" type="search" placeholder="${escapeHtml(t('searchPlaceholder'))}" aria-label="${escapeHtml(t('searchAria'))}" data-task-search value="${escapeHtml(search)}">
    <select id="task-filter" name="task-filter" data-task-filter aria-label="${escapeHtml(t('filterAria'))}">${statusOptions}</select>
    ${subjectChip}
    <span class="toolbar-count">${escapeHtml(countLabel)}</span>
  </div>
  ${body}
</section>`
}

const renderTaskForm = (user, task) => {
  const subjects = getSubjectsByName(user.id)
  const values = task || { title: '', description: '', subjectId: null, dueDate: '', priority: 'medium' }
  const subjectOptions = subjects.map((subject) => `<option value="${subject.id}"${values.subjectId === subject.id ? ' selected' : ''}>${escapeHtml(subject.name)}</option>`).join('')
  const priorityOptions = [
    ['low', t('priorityOptLow')],
    ['medium', t('priorityOptMedium')],
    ['high', t('priorityOptHigh')]
  ].map(([value, label]) => `<option value="${value}"${values.priority === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const subjectHelp = subjects.length === 0
    ? `<span class="form-help">${escapeHtml(t('helpCreateSubjectPrefix'))}<a class="text-link" href="#/subjects/new">${escapeHtml(t('helpCreateSubjectLink'))}</a>${escapeHtml(t('helpCreateSubjectSuffix'))}</span>`
    : ''

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('taskFormEyebrow')), title: escapeHtml(task ? t('editTaskHeading') : t('addTaskHeading')), text: escapeHtml(t('taskFormSubtitle')), action: `<a class="btn btn-secondary" href="#/tasks">${backArrow()} ${escapeHtml(t('backToTasks'))}</a>`, reveal: false })}
<section class="panel form-panel">
  <div data-form-errors></div>
  <form data-form="task" data-id="${task ? task.id : ''}" novalidate>
    <div class="form-grid">
      <div class="form-field full"><label for="title">${escapeHtml(t('labelTaskTitle'))}</label><input id="title" name="title" maxlength="180" placeholder="${escapeHtml(t('placeholderTaskTitle'))}" value="${escapeHtml(values.title)}" required></div>
      <div class="form-field full"><label for="description">${escapeHtml(t('labelNotes'))}</label><textarea id="description" name="description" maxlength="2000" placeholder="${escapeHtml(t('placeholderNotes'))}">${escapeHtml(values.description)}</textarea></div>
      <div class="form-field"><label for="subject_id">${escapeHtml(t('labelSubject'))}</label><select id="subject_id" name="subject_id"><option value="">${escapeHtml(t('noSubject'))}</option>${subjectOptions}</select>${subjectHelp}</div>
      <div class="form-field"><label for="due_date">${escapeHtml(t('labelDeadline'))}</label><input id="due_date" name="due_date" type="date" value="${escapeHtml(values.dueDate || '')}"></div>
      <div class="form-field"><label for="priority">${escapeHtml(t('labelPriority'))}</label><select id="priority" name="priority">${priorityOptions}</select></div>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${escapeHtml(task ? t('saveChanges') : t('addTaskBtn'))}</button><a class="btn btn-secondary" href="#/tasks">${escapeHtml(t('cancel'))}</a></div>
  </form>
</section>`
}

/* ---------- Subjects ---------- */

const renderSubjectCard = (user, subject) => {
  const subjectTasks = getTasks(user.id).filter((task) => task.subjectId === subject.id)
  const count = subjectTasks.length
  const done = subjectTasks.filter((task) => task.status === 'completed').length
  const percent = count ? Math.round(done / count * 100) : 0
  const color = escapeHtml(subject.color)

  return `<article class="subject-card reveal">
    <div class="subject-color" style="--subject-color:${color};background:color-mix(in srgb, var(--subject-color) 14%, var(--surface));color:var(--subject-color)">▤</div>
    <h3>${escapeHtml(subject.name)}</h3>
    <p>${escapeHtml(subject.description || t('defaultSubjectDesc'))}</p>
    <div class="progress-line"><span data-progress="${percent}" style="background:${color}"></span></div>
    <div class="subject-stats"><span>${escapeHtml(t('subjectDoneStats', { done, count }))}</span><strong>${percent}%</strong></div>
    <div class="subject-actions">
      <a class="btn btn-secondary btn-small" href="#/tasks?subject_id=${subject.id}">${escapeHtml(t('viewTasksBtn'))}</a>
      <a class="btn btn-secondary btn-small" href="#/subjects/${subject.id}/edit">${escapeHtml(t('editBtn'))}</a>
      <button class="icon-action delete" type="button" data-action="delete-subject" data-id="${subject.id}" title="${escapeHtml(t('deleteSubjectTitle'))}" aria-label="${escapeHtml(t('deleteSubjectAria', { name: subject.name }))}" data-confirm="${escapeHtml(t('confirmDeleteSubject'))}">×</button>
    </div>
  </article>`
}

const renderSubjectsPage = (user) => {
  const subjects = getSubjects(user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const body = subjects.length === 0
    ? `<section class="panel empty-state reveal"><div class="empty-illustration">▤</div><h3>${escapeHtml(t('emptySubjectsTitle'))}</h3><p>${escapeHtml(t('emptySubjectsText'))}</p><a class="btn btn-primary" href="#/subjects/new">＋ ${escapeHtml(t('createSubjectBtn'))}</a></section>`
    : `<section class="subject-grid">${subjects.map((subject) => renderSubjectCard(user, subject)).join('')}</section>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('subjectsEyebrow')), title: escapeHtml(t('subjectsTitle')), text: escapeHtml(t('subjectsSubtitle')), action: `<a class="btn btn-primary" href="#/subjects/new"><span>＋</span> ${escapeHtml(t('addSubjectBtn'))}</a>` })}
${body}`
}

const renderSubjectForm = (subject) => {
  const values = subject || { name: '', description: '', color: SUBJECT_DEFAULT_COLOR }

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('subjectFormEyebrow')), title: escapeHtml(subject ? t('editSubjectHeading') : t('createSubjectHeading')), text: escapeHtml(t('subjectFormSubtitle')), action: `<a class="btn btn-secondary" href="#/subjects">${backArrow()} ${escapeHtml(t('backToSubjects'))}</a>`, reveal: false })}
<section class="panel form-panel">
  <div data-form-errors></div>
  <form data-form="subject" data-id="${subject ? subject.id : ''}" novalidate>
    <div class="form-grid">
      <div class="form-field full"><label for="name">${escapeHtml(t('labelSubjectName'))}</label><input id="name" name="name" maxlength="100" placeholder="${escapeHtml(t('placeholderSubjectName'))}" value="${escapeHtml(values.name)}" required></div>
      <div class="form-field full"><label for="description">${escapeHtml(t('labelDescription'))}</label><textarea id="description" name="description" maxlength="500" placeholder="${escapeHtml(t('placeholderSubjectDesc'))}">${escapeHtml(values.description)}</textarea><span class="form-help">${escapeHtml(t('helpSubjectDesc'))}</span></div>
      <div class="form-field"><label for="color">${escapeHtml(t('labelSubjectColor'))}</label><input id="color" name="color" type="color" value="${escapeHtml(values.color)}" style="padding:5px;max-width:100px"></div>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${escapeHtml(subject ? t('saveChanges') : t('createSubjectSubmit'))}</button><a class="btn btn-secondary" href="#/subjects">${escapeHtml(t('cancel'))}</a></div>
  </form>
</section>`
}

/* ---------- Calendar ---------- */

const getWeekDays = () => [t('dayMon'), t('dayTue'), t('dayWed'), t('dayThu'), t('dayFri'), t('daySat'), t('daySun')]
const CALENDAR_CELLS = 42
const MAX_TASKS_PER_DAY = 3

const toMonthKey = (date) => `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}`

const shiftMonth = (date, offset) => new Date(date.getFullYear(), date.getMonth() + offset, 1)

const renderCalendarTask = (task) => {
  const classes = ['calendar-task', task.status === 'completed' ? 'completed' : '', task.priority === 'high' ? 'high' : ''].filter(Boolean).join(' ')
  return `<a class="${classes}" href="#/tasks/${task.id}/edit" title="${escapeHtml(task.title)}">${escapeHtml(task.title)}</a>`
}

const renderCalendar = (user, monthKey) => {
  const [year, month] = monthKey.split('-').map(Number)
  const firstOfMonth = new Date(year, month - 1, 1)
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7
  const gridStart = new Date(year, month - 1, 1 - mondayOffset)
  const today = todayKey()

  const tasksByDate = getTasks(user.id)
    .filter((task) => task.dueDate)
    .sort(compareByDueThenPriority)
    .reduce((groups, task) => {
      groups[task.dueDate] = [...(groups[task.dueDate] || []), task]
      return groups
    }, {})

  const cells = Array.from({ length: CALENDAR_CELLS }, (_, index) => {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index)
    const key = toDateKey(cellDate)
    const isToday = key === today
    const sameMonth = cellDate.getMonth() === firstOfMonth.getMonth()
    const dayTasks = tasksByDate[key] || []
    const extra = dayTasks.length - MAX_TASKS_PER_DAY
    const classes = ['calendar-cell', sameMonth ? '' : 'muted-day', isToday ? 'today' : ''].filter(Boolean).join(' ')
    return `<div class="${classes}"><div class="calendar-date"><strong>${cellDate.getDate()}</strong><span>${isToday ? escapeHtml(t('todayBtn')) : ''}</span></div>${dayTasks.slice(0, MAX_TASKS_PER_DAY).map(renderCalendarTask).join('')}${extra > 0 ? `<span class="calendar-task">${escapeHtml(t('moreTasks', { count: extra }))}</span>` : ''}</div>`
  }).join('')

  const monthTitle = firstOfMonth.toLocaleDateString(getLocale(), { month: 'long', year: 'numeric' })
  const toolbar = `<div class="calendar-toolbar"><a class="btn btn-secondary btn-small" href="#/calendar?month=${toMonthKey(shiftMonth(firstOfMonth, -1))}" aria-label="${escapeHtml(t('prevMonthAria'))}">${backArrow()}</a><a class="btn btn-secondary btn-small" href="#/calendar">${escapeHtml(t('todayBtn'))}</a><a class="btn btn-secondary btn-small" href="#/calendar?month=${toMonthKey(shiftMonth(firstOfMonth, 1))}" aria-label="${escapeHtml(t('nextMonthAria'))}">${forwardArrow()}</a></div>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('calendarEyebrow')), title: escapeHtml(t('calendarHeading')), text: escapeHtml(t('calendarSubtitle')), action: renderAddTaskButton() })}
<section class="panel reveal">
  ${renderPanelHeader({ title: escapeHtml(monthTitle), subtitle: escapeHtml(t('calendarPanelSub')), side: toolbar })}
  <div class="calendar-grid">${getWeekDays().map((day) => `<div class="calendar-day-name">${escapeHtml(day)}</div>`).join('')}${cells}</div>
  <div class="mini-legend" style="margin-top:15px"><span><i class="legend-dot"></i>${escapeHtml(t('legendPending'))}</span><span><i class="legend-dot" style="background:var(--success)"></i>${escapeHtml(t('legendCompleted'))}</span><span style="color:var(--error)">${escapeHtml(t('legendHigh'))}</span></div>
</section>`
}

/* ---------- Data, Export & GitHub Gist Sync ---------- */

const renderDataPage = (user, isSyncBusy = false) => {
  const gistConfig = loadGistConfig()
  const subjectsCount = getSubjects(user.id).length
  const tasksCount = getTasks(user.id).length
  const isConnected = Boolean(gistConfig.token)
  const importMode = getPreferredImportMode()
  const statusPill = isConnected
    ? `<span class="pill pill-completed">✓ ${escapeHtml(t('gistConnected'))}</span>`
    : `<span class="pill">${escapeHtml(t('gistNotConfigured'))}</span>`

  const lastSyncedText = gistConfig.lastSyncedAt
    ? t('lastSyncedLabel', { time: formatDateTime(gistConfig.lastSyncedAt) })
    : t('neverSyncedLabel')

  const gistLinkHtml = gistConfig.gistUrl
    ? `<a class="text-link" href="${escapeHtml(gistConfig.gistUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('openGistLink'))} ${externalArrow()}</a>`
    : ''

  const disabledAttr = isSyncBusy ? ' disabled' : ''
  const editableProfileName = user.name === 'Student' ? '' : user.name

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('dataEyebrow')), title: escapeHtml(t('dataTitle')), text: escapeHtml(t('dataSubtitle')) })}
<div data-form-errors></div>
<div class="data-grid">
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('gistPanelTitle')), subtitle: escapeHtml(t('gistPanelSub')), side: statusPill })}
      <form data-form="gist" novalidate>
        <div class="form-grid">
          <div class="form-field full">
            <label for="github_token">${escapeHtml(t('labelGithubToken'))}</label>
            <input id="github_token" name="github_token" type="password" dir="ltr" autocomplete="current-password" placeholder="${escapeHtml(t('placeholderGithubToken'))}" value="${escapeHtml(gistConfig.token)}" required>
            <span class="form-help">${escapeHtml(t('helpGithubTokenPrefix'))}<a class="text-link" href="https://github.com/settings/tokens/new?scopes=gist&description=StudyFlow+Sync" target="_blank" rel="noopener noreferrer">${escapeHtml(t('helpGithubTokenLink'))} ${externalArrow()}</a></span>
          </div>
          <div class="form-field full">
            <label for="gist_id">${escapeHtml(t('labelGistId'))}</label>
            <input id="gist_id" name="gist_id" dir="ltr" autocomplete="off" placeholder="${escapeHtml(t('placeholderGistId'))}" value="${escapeHtml(gistConfig.gistId)}">
            <span class="form-help">${escapeHtml(t('helpGistId'))}</span>
          </div>
          <div class="form-field full">
            <label class="checkbox-row" for="auto_sync">
              <input id="auto_sync" name="auto_sync" type="checkbox"${gistConfig.autoSync ? ' checked' : ''}>
              <span>${escapeHtml(t('labelAutoSync'))}</span>
            </label>
          </div>
        </div>
        <div class="btn-wrap">
          <button class="btn btn-primary" type="button" data-action="gist-push"${disabledAttr}>↑ ${escapeHtml(t('pushToGithub'))}</button>
          <button class="btn btn-secondary" type="button" data-action="gist-pull"${disabledAttr}>↓ ${escapeHtml(t('pullFromGithub'))}</button>
          <button class="btn btn-secondary" type="submit"${disabledAttr}>${escapeHtml(t('saveGistSettings'))}</button>
          ${isConnected ? `<button class="btn btn-danger" type="button" data-action="gist-disconnect" data-confirm="${escapeHtml(t('confirmDisconnectGist'))}"${disabledAttr}>${escapeHtml(t('disconnectGist'))}</button>` : ''}
        </div>
      </form>
      <div class="sync-meta">
        <span>${escapeHtml(lastSyncedText)}</span>
        ${gistLinkHtml}
      </div>
    </section>
  </div>
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('backupPanelTitle')), subtitle: escapeHtml(t('backupPanelSub')) })}
      <p style="color:var(--muted);font-size:12px;margin:0 0 14px">${escapeHtml(t('summaryCounts', { subjects: subjectsCount, tasks: tasksCount }))}</p>
      <div class="form-field">
        <label for="import_mode">${escapeHtml(t('importModeLabel'))}</label>
        <select id="import_mode" name="import_mode" data-import-mode>
          <option value="merge"${importMode === 'merge' ? ' selected' : ''}>${escapeHtml(t('importModeMerge'))}</option>
          <option value="replace"${importMode === 'replace' ? ' selected' : ''}>${escapeHtml(t('importModeReplace'))}</option>
        </select>
      </div>
      <div class="btn-wrap">
        <button class="btn btn-primary" type="button" data-action="export-json">↓ ${escapeHtml(t('exportJsonBtn'))}</button>
        <button class="btn btn-secondary" type="button" data-action="trigger-import-json">↑ ${escapeHtml(t('importJsonBtn'))}</button>
        <input class="file-input-hidden" id="backup_file_input" name="backup_file_input" type="file" accept=".json,application/json" data-backup-file>
      </div>
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('profilePanelTitle')), subtitle: escapeHtml(t('profilePanelSub')) })}
      <form data-form="profile" novalidate>
        <div class="form-field">
          <label for="profile_name">${escapeHtml(t('labelProfileName'))}</label>
          <input id="profile_name" name="profile_name" autocomplete="name" maxlength="80" placeholder="${escapeHtml(t('defaultUserName'))}" value="${escapeHtml(editableProfileName)}" required>
        </div>
        <div class="btn-wrap">
          <button class="btn btn-secondary" type="submit">${escapeHtml(t('saveProfileBtn'))}</button>
        </div>
      </form>
    </section>
  </div>
</div>`
}
