// HTML templates that mirror the original PHP pages

const SUBJECT_DEFAULT_COLOR = '#6259d9'

const NAV_ITEMS = [
  { page: 'dashboard', href: '#/dashboard', icon: '⌂', label: 'Dashboard' },
  { page: 'tasks', href: '#/tasks', icon: '☷', label: 'My tasks' },
  { page: 'subjects', href: '#/subjects', icon: '▤', label: 'Subjects' },
  { page: 'calendar', href: '#/calendar', icon: '▦', label: 'Calendar' }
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

const renderThemeToggle = () => {
  const dark = isDarkTheme()
  return `<button class="theme-toggle" type="button" data-action="toggle-theme" aria-label="Current theme: ${dark ? 'dark' : 'light'} mode. Switch theme"><span data-theme-icon>${dark ? '☾' : '☼'}</span><span data-theme-label>${dark ? 'Dark Mode' : 'Light Mode'}</span></button>`
}

const renderToast = ({ type, message }, dismissible = true) => `<div class="toast toast-${escapeHtml(type)}" role="${type === 'error' ? 'alert' : 'status'}"><span>${type === 'success' ? '✓' : '!'}</span>${escapeHtml(message)}${dismissible ? '<button type="button" class="toast-close" data-action="dismiss-toast" aria-label="Dismiss notification">×</button>' : ''}</div>`

const renderToasts = (items, dismissible = true) => items.map((item) => renderToast(item, dismissible)).join('')

const renderErrorToasts = (errors) => renderToasts(errors.map((message) => ({ type: 'error', message })), false)

const renderEmptyState = ({ icon, title, text, action = '' }) => `<div class="empty-state"><div class="empty-illustration">${icon}</div><h3>${title}</h3><p>${text}</p>${action}</div>`

const renderPageHeading = ({ eyebrow, title, text, action, reveal = true }) => `<section class="page-heading${reveal ? ' reveal' : ''}"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${text}</p></div>${action}</section>`

const renderPanelHeader = ({ title, subtitle, side = '' }) => `<div class="panel-header"><div><h2 class="panel-title">${title}</h2><p class="panel-subtitle">${subtitle}</p></div>${side}</div>`

const ADD_TASK_BUTTON = '<a class="btn btn-primary" href="#/tasks/new">＋ Add task</a>'

/* ---------- Layouts ---------- */

const renderShell = ({ user, pageTitle, activePage, flashes, content }) => {
  const navLinks = NAV_ITEMS.map((item) => `<a class="nav-link ${item.page === activePage ? 'active' : ''}" href="${item.href}"${item.page === activePage ? ' aria-current="page"' : ''}><span class="nav-icon">${item.icon}</span> ${item.label}</a>`).join('')
  const userInitials = escapeHtml(initials(user.name))

  return `
<div class="app-shell">
  <aside class="sidebar" id="sidebar">
    <a class="brand" href="#/dashboard" aria-label="StudyFlow dashboard">
      <span class="brand-mark">${BRAND_SVG}</span>
      <span>Study<span class="brand-light">Flow</span><small>YOUR LEARNING SPACE</small></span>
    </a>
    <div class="sidebar-label">WORKSPACE</div>
    <nav class="nav-list" aria-label="Main navigation">${navLinks}</nav>
    <div class="sidebar-bottom">
      <div class="focus-card">
        <span class="focus-spark">✦</span>
        <strong>Small steps add up.</strong>
        <p>A little progress each day leads to big results.</p>
      </div>
      <div class="user-card">
        <span class="avatar">${userInitials}</span>
        <span class="user-meta"><strong>${escapeHtml(user.name)}</strong><small>${escapeHtml(user.email)}</small></span>
      </div>
    </div>
  </aside>
  <main class="main-area">
    <header class="topbar">
      <button class="icon-button mobile-menu" type="button" data-action="open-menu" aria-label="Open navigation">☰</button>
      <div class="breadcrumb"><span>Workspace</span><span class="crumb-slash">/</span><strong>${escapeHtml(pageTitle)}</strong></div>
      <div class="topbar-actions">
        ${renderThemeToggle()}
        <span class="topbar-avatar">${userInitials}</span>
      </div>
    </header>
    ${renderToasts(flashes)}
    <div class="page-content">${content}</div>
    <footer class="page-footer"><span>Made for your next breakthrough.</span><span>StudyFlow <span class="footer-dot">·</span> Keep showing up.</span></footer>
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

  const progressTitle = total === 0 ? 'Your journey starts here' : progress === 100 ? 'Look at you go!' : 'You’re building momentum'
  const progressText = total === 0
    ? 'Add your first task and start turning plans into progress.'
    : `${completed} of ${total} tasks completed. Keep your next step small and achievable.`

  const statCards = [
    { label: 'All study tasks', icon: '☷', value: total, note: 'Everything on your plate', noteClass: '' },
    { label: 'Completed', icon: '✓', value: completed, note: `${progress}% overall completion`, noteClass: ' positive' },
    { label: 'Due today', icon: '◷', value: dueToday, note: 'Pending tasks for today', noteClass: '' },
    { label: 'Overdue', icon: '!', value: overdue, note: overdue ? 'A good place to restart' : 'You are all caught up', noteClass: '' }
  ].map((card) => `<article class="stat-card reveal"><div class="stat-top">${card.label} <span class="stat-icon">${card.icon}</span></div><div class="stat-value">${card.value}</div><div class="stat-note${card.noteClass}">${card.note}</div></article>`).join('')

  const nextUpHtml = nextUp.length === 0
    ? renderEmptyState({ icon: '✦', title: 'Clear desk, clear mind.', text: 'You have no pending tasks. Add a study task to plan your next win.', action: '<a class="btn btn-primary" href="#/tasks/new">＋ Add your first task</a>' })
    : `<div class="task-list">${nextUp.map((task) => `<div class="task-item"><input class="task-check" id="task-check-${task.id}" name="task-check-${task.id}" type="checkbox" data-action="toggle-task" data-id="${task.id}" aria-label="Mark ${escapeHtml(task.title)} completed"><div class="task-main"><span class="task-name">${escapeHtml(task.title)}</span><div class="task-meta"><span>${escapeHtml(getSubjectName(user.id, task.subjectId) || 'Unassigned')}</span><span>·</span><span class="pill pill-${task.priority}">${priorityLabel(task.priority)} priority</span></div></div><span class="task-date">${task.dueDate ? formatDate(task.dueDate, { month: 'short', day: 'numeric' }) : 'No deadline'}</span></div>`).join('')}</div>`

  const deadlinesHtml = deadlines.length === 0
    ? renderEmptyState({ icon: '▦', title: 'Nothing looming.', text: 'No upcoming deadlines. Enjoy the breathing room or plan ahead.' })
    : deadlines.map((task) => {
      const diff = daysBetween(today, task.dueDate)
      const status = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : `In ${diff} days`
      return `<div class="deadline-row"><div class="date-block"><strong>${formatDate(task.dueDate, { day: '2-digit' })}</strong><small>${formatDate(task.dueDate, { month: 'short' })}</small></div><div class="deadline-copy"><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(getSubjectName(user.id, task.subjectId) || 'No subject')}</small></div><div class="deadline-status">${status}</div></div>`
    }).join('')

  return `
${renderPageHeading({ eyebrow: 'YOUR LEARNING SPACE <span>✦</span>', title: `Hey, ${escapeHtml(firstName(user.name))}. Ready to make progress?`, text: 'Every focused session brings you one step closer to your goals.', action: '<a class="btn btn-primary" href="#/tasks/new"><span>＋</span> Add a study task</a>' })}
<section class="stats-grid">${statCards}</section>
<div class="dashboard-grid">
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: 'Your progress', subtitle: 'Every completed task counts.', side: '<a class="text-link" href="#/tasks">View all tasks ↗</a>' })}
      <div class="progress-layout">
        <svg class="progress-ring" viewBox="0 0 100 100" role="img" aria-label="${progress} percent complete"><circle class="track" cx="50" cy="50" r="40"/><circle class="fill" cx="50" cy="50" r="40" stroke-dasharray="${PROGRESS_CIRCUMFERENCE}" stroke-dashoffset="${PROGRESS_CIRCUMFERENCE - (PROGRESS_CIRCUMFERENCE * progress / 100)}"/><text x="50" y="51">${progress}%</text></svg>
        <div class="progress-copy"><strong>${progressTitle}</strong><p>${progressText}</p><div class="mini-legend"><span><i class="legend-dot"></i>${completed} completed</span><span><i class="legend-dot pending"></i>${pending} pending</span></div></div>
      </div>
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: 'Next up', subtitle: 'A short list to help you focus.', side: '<a class="text-link" href="#/tasks">Manage tasks ↗</a>' })}
      ${nextUpHtml}
    </section>
  </div>
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: 'Upcoming deadlines', subtitle: 'A little planning goes a long way.', side: '<a class="text-link" href="#/calendar">Calendar ↗</a>' })}
      ${deadlinesHtml}
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: 'A gentle reminder', subtitle: 'Progress over perfection.', side: '<span class="stat-icon">✧</span>' })}
      <p style="color:var(--muted);font-size:12px;margin:0">You do not need a perfect study day. Choose one meaningful task, give it your attention, and let consistency do the rest.</p>
      <a class="btn btn-secondary" style="margin-top:16px" href="#/subjects">Organize subjects →</a>
    </section>
  </div>
</div>`
}

/* ---------- Tasks ---------- */

const renderTaskRow = (user, task) => {
  const overdue = isTaskOverdue(task)
  const completed = task.status === 'completed'
  const statusClass = completed ? 'pill-completed' : overdue ? 'pill-overdue' : ''
  const statusLabel = completed ? 'Completed' : overdue ? 'Overdue' : 'Pending'
  const toggleLabel = completed ? 'Mark pending' : 'Mark completed'

  return `<tr data-task-row data-status="${task.status}">
    <td><span class="table-title">${escapeHtml(task.title)}</span>${task.description ? `<span class="table-sub">${escapeHtml(truncate(task.description, 72))}</span>` : ''}</td>
    <td>${escapeHtml(getSubjectName(user.id, task.subjectId) || '—')}</td>
    <td>${task.dueDate ? formatDate(task.dueDate, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No deadline'}${overdue ? '<span class="table-sub" style="color:var(--error)">Overdue</span>' : ''}</td>
    <td><span class="pill pill-${task.priority}">${priorityLabel(task.priority)}</span></td>
    <td><span class="pill ${statusClass}">${statusLabel}</span></td>
    <td><div class="table-actions">
      <button class="icon-action" type="button" data-action="toggle-task" data-id="${task.id}" title="${toggleLabel}" aria-label="${toggleLabel}">${completed ? '↶' : '✓'}</button>
      <a class="icon-action" href="#/tasks/${task.id}/edit" title="Edit task" aria-label="Edit task">✎</a>
      <button class="icon-action delete" type="button" data-action="delete-task" data-id="${task.id}" title="Delete task" aria-label="Delete task" data-confirm="Permanently delete this task?">×</button>
    </div></td>
  </tr>`
}

const renderTasksPage = (user, { subjectFilterId, search, status }) => {
  const subjectFilter = subjectFilterId ? getSubject(user.id, subjectFilterId) : null
  const tasks = getTasks(user.id)
    .filter((task) => !subjectFilter || task.subjectId === subjectFilter.id)
    .sort(compareTaskList)

  const statusOptions = [['all', 'All visible statuses'], ['pending', 'Pending'], ['completed', 'Completed']]
    .map(([value, label]) => `<option value="${value}"${value === status ? ' selected' : ''}>${label}</option>`).join('')

  const subjectChip = subjectFilter
    ? `<a class="text-link" href="#/tasks" title="Clear subject filter" aria-label="Clear subject filter ${escapeHtml(subjectFilter.name)}">Subject: ${escapeHtml(subjectFilter.name)} ×</a>`
    : ''

  const body = tasks.length === 0
    ? renderEmptyState({ icon: '☷', title: 'No tasks in this view.', text: 'Add a task or change your filters to see your study plan here.', action: '<a class="btn btn-primary" href="#/tasks/new">＋ Add a study task</a>' })
    : `<div class="table-wrap"><table class="data-table"><thead><tr><th>Task</th><th>Subject</th><th>Deadline</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead><tbody>${tasks.map((task) => renderTaskRow(user, task)).join('')}</tbody></table></div><div class="filter-empty" id="filterEmpty" hidden>No tasks match your search or filter.</div>`

  return `
${renderPageHeading({ eyebrow: 'ONE STEP AT A TIME', title: 'My tasks', text: 'All your study commitments, in one clear list.', action: ADD_TASK_BUTTON })}
<section class="panel reveal">
  <div class="toolbar">
    <input class="toolbar-input" id="task-search" name="task-search" type="search" placeholder="Search tasks or subjects…" aria-label="Search tasks" data-task-search value="${escapeHtml(search)}">
    <select id="task-filter" name="task-filter" data-task-filter aria-label="Filter task status">${statusOptions}</select>
    ${subjectChip}
    <span style="margin-left:auto;color:var(--muted);font-size:11px">${tasks.length} task${tasks.length === 1 ? '' : 's'}</span>
  </div>
  ${body}
</section>`
}

const renderTaskForm = (user, task) => {
  const subjects = getSubjectsByName(user.id)
  const values = task || { title: '', description: '', subjectId: null, dueDate: '', priority: 'medium' }
  const subjectOptions = subjects.map((subject) => `<option value="${subject.id}"${values.subjectId === subject.id ? ' selected' : ''}>${escapeHtml(subject.name)}</option>`).join('')
  const priorityOptions = [['low', 'Low — when you can'], ['medium', 'Medium — important'], ['high', 'High — focus soon']]
    .map(([value, label]) => `<option value="${value}"${values.priority === value ? ' selected' : ''}>${label}</option>`).join('')

  return `
${renderPageHeading({ eyebrow: 'MAKE A PLAN', title: task ? 'Edit your task' : 'Add a study task', text: 'Give your next study session a clear goal.', action: '<a class="btn btn-secondary" href="#/tasks">← Back to tasks</a>', reveal: false })}
<section class="panel form-panel">
  <div data-form-errors></div>
  <form data-form="task" data-id="${task ? task.id : ''}" novalidate>
    <div class="form-grid">
      <div class="form-field full"><label for="title">Task title *</label><input id="title" name="title" maxlength="180" placeholder="e.g. Revise recursion and solve 5 problems" value="${escapeHtml(values.title)}" required></div>
      <div class="form-field full"><label for="description">Notes</label><textarea id="description" name="description" maxlength="2000" placeholder="Add chapters, links, or what you want to accomplish.">${escapeHtml(values.description)}</textarea></div>
      <div class="form-field"><label for="subject_id">Subject</label><select id="subject_id" name="subject_id"><option value="">No subject</option>${subjectOptions}</select>${subjects.length === 0 ? '<span class="form-help">You can <a class="text-link" href="#/subjects/new">create a subject</a> first.</span>' : ''}</div>
      <div class="form-field"><label for="due_date">Deadline</label><input id="due_date" name="due_date" type="date" value="${escapeHtml(values.dueDate || '')}"></div>
      <div class="form-field"><label for="priority">Priority</label><select id="priority" name="priority">${priorityOptions}</select></div>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${task ? 'Save changes' : 'Add task'}</button><a class="btn btn-secondary" href="#/tasks">Cancel</a></div>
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
    <p>${escapeHtml(subject.description || 'A space for focused learning.')}</p>
    <div class="progress-line"><span data-progress="${percent}" style="background:${color}"></span></div>
    <div class="subject-stats"><span>${done} of ${count} tasks done</span><strong>${percent}%</strong></div>
    <div class="subject-actions">
      <a class="btn btn-secondary btn-small" href="#/tasks?subject_id=${subject.id}">View tasks</a>
      <a class="btn btn-secondary btn-small" href="#/subjects/${subject.id}/edit">Edit</a>
      <button class="icon-action delete" type="button" data-action="delete-subject" data-id="${subject.id}" title="Delete subject" aria-label="Delete ${escapeHtml(subject.name)}" data-confirm="Delete this subject? Its tasks will remain but become unassigned.">×</button>
    </div>
  </article>`
}

const renderSubjectsPage = (user) => {
  const subjects = getSubjects(user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const body = subjects.length === 0
    ? `<section class="panel empty-state reveal"><div class="empty-illustration">▤</div><h3>Start with your subjects.</h3><p>Create a subject for each class, course, or skill you want to work on. Your tasks will find their place here.</p><a class="btn btn-primary" href="#/subjects/new">＋ Create a subject</a></section>`
    : `<section class="subject-grid">${subjects.map((subject) => renderSubjectCard(user, subject)).join('')}</section>`

  return `
${renderPageHeading({ eyebrow: 'YOUR STUDY COLLECTION', title: 'Subjects', text: 'Give every area of learning its own space.', action: '<a class="btn btn-primary" href="#/subjects/new"><span>＋</span> Add subject</a>' })}
${body}`
}

const renderSubjectForm = (subject) => {
  const values = subject || { name: '', description: '', color: SUBJECT_DEFAULT_COLOR }

  return `
${renderPageHeading({ eyebrow: 'KEEP IT ORGANIZED', title: subject ? 'Edit subject' : 'Create a subject', text: 'Set up a home for related study tasks.', action: '<a class="btn btn-secondary" href="#/subjects">← Back to subjects</a>', reveal: false })}
<section class="panel form-panel">
  <div data-form-errors></div>
  <form data-form="subject" data-id="${subject ? subject.id : ''}" novalidate>
    <div class="form-grid">
      <div class="form-field full"><label for="name">Subject name *</label><input id="name" name="name" maxlength="100" placeholder="e.g. Data Structures" value="${escapeHtml(values.name)}" required></div>
      <div class="form-field full"><label for="description">Description</label><textarea id="description" name="description" maxlength="500" placeholder="What are you learning in this subject?">${escapeHtml(values.description)}</textarea><span class="form-help">Optional · Up to 500 characters.</span></div>
      <div class="form-field"><label for="color">Subject color</label><input id="color" name="color" type="color" value="${escapeHtml(values.color)}" style="padding:5px;max-width:100px"></div>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${subject ? 'Save changes' : 'Create subject'}</button><a class="btn btn-secondary" href="#/subjects">Cancel</a></div>
  </form>
</section>`
}

/* ---------- Calendar ---------- */

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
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
    return `<div class="${classes}"><div class="calendar-date"><strong>${cellDate.getDate()}</strong><span>${isToday ? 'Today' : ''}</span></div>${dayTasks.slice(0, MAX_TASKS_PER_DAY).map(renderCalendarTask).join('')}${extra > 0 ? `<span class="calendar-task">+${extra} more</span>` : ''}</div>`
  }).join('')

  const monthTitle = firstOfMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const toolbar = `<div class="calendar-toolbar"><a class="btn btn-secondary btn-small" href="#/calendar?month=${toMonthKey(shiftMonth(firstOfMonth, -1))}" aria-label="Previous month">←</a><a class="btn btn-secondary btn-small" href="#/calendar">Today</a><a class="btn btn-secondary btn-small" href="#/calendar?month=${toMonthKey(shiftMonth(firstOfMonth, 1))}" aria-label="Next month">→</a></div>`

  return `
${renderPageHeading({ eyebrow: 'SEE THE BIG PICTURE', title: 'Your calendar', text: 'Deadlines are easier to manage when you can see them coming.', action: ADD_TASK_BUTTON })}
<section class="panel reveal">
  ${renderPanelHeader({ title: monthTitle, subtitle: 'Tasks with a deadline appear on their due date.', side: toolbar })}
  <div class="calendar-grid">${WEEK_DAYS.map((day) => `<div class="calendar-day-name">${day}</div>`).join('')}${cells}</div>
  <div class="mini-legend" style="margin-top:15px"><span><i class="legend-dot"></i>Pending task</span><span><i class="legend-dot" style="background:var(--success)"></i>Completed task</span><span style="color:var(--error)">▎ High priority</span></div>
</section>`
}
