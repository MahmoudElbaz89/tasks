// Bilingual HTML templates (English & Arabic RTL) with all TickTick features

const SUBJECT_DEFAULT_COLOR = '#6259d9'

const getNavItems = () => [
  { page: 'dashboard', href: '#/dashboard', icon: '⌂', label: t('navDashboard') },
  { page: 'summary', href: '#/summary', icon: '☀', label: t('navSummary') },
  { page: 'tasks', href: '#/tasks', icon: '☷', label: t('navTasks') },
  { page: 'habits', href: '#/habits', icon: '✦', label: t('navHabits') },
  { page: 'pomodoro', href: '#/pomodoro', icon: '◷', label: t('navPomodoro'), hasPomoBadge: true },
  { page: 'matrix', href: '#/matrix', icon: '⊞', label: t('navMatrix') },
  { page: 'calendar', href: '#/calendar', icon: '▦', label: t('navCalendar') },
  { page: 'subjects', href: '#/subjects', icon: '▤', label: t('navSubjects') },
  { page: 'history', href: '#/history', icon: '⏱', label: t('navHistory') },
  { page: 'data', href: '#/data', icon: '⇅', label: t('navData') }
]

const BRAND_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 8.5 16 4l10 4.5v14L16 27 6 22.5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m11 16 3.2 3.2L21.5 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'

const isDarkTheme = () => document.documentElement.dataset.theme === 'dark'

/* ---------- Sorting helpers ---------- */

const compareByPinDuePriority = (a, b) => {
  if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
  if (!a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1
  if ((a.dueTime || '') !== (b.dueTime || '')) {
    if (!a.dueTime !== !b.dueTime) return a.dueTime ? -1 : 1
    return a.dueTime < b.dueTime ? -1 : 1
  }
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
}

const compareTaskList = (a, b) => {
  const aCompleted = a.status === 'completed'
  const bCompleted = b.status === 'completed'
  if (aCompleted !== bCompleted) return aCompleted ? 1 : -1
  const byPinDue = compareByPinDuePriority(a, b)
  if (byPinDue !== 0) return byPinDue
  return b.createdAt.localeCompare(a.createdAt)
}

const isTaskOverdue = (task) => task.status !== 'completed' && Boolean(task.dueDate) && task.dueDate < todayKey()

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

const formatAwakeBadgeText = (wakeTime) => {
  const parts = getAwakeDurationParts(wakeTime)
  if (!parts) return ''
  if (parts.hours > 0) return t('awakeSinceShort', { time: wakeTime, hours: parts.hours, minutes: parts.minutes })
  return t('awakeSinceMinsOnly', { time: wakeTime, minutes: parts.minutes })
}

const renderAwakeBadge = (wakeTime) => {
  const text = formatAwakeBadgeText(wakeTime)
  if (!text) return ''
  return `<a class="pill pill-progress" href="#/summary" data-awake-badge>${escapeHtml(text)}</a>`
}

const renderTagChips = (tags) => {
  if (!tags || tags.length === 0) return ''
  return `<div class="tag-list">${tags.map((tag) => `<button type="button" class="tag-chip" data-action="select-tag" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`).join('')}</div>`
}

const renderInlineSubtasks = (task) => {
  const subs = task.subtasks || []
  if (subs.length === 0) return ''
  return `<div class="inline-subtasks">${subs.map((sub) => `<label class="inline-subtask${sub.done ? ' done' : ''}"><input type="checkbox" name="sub_${task.id}_${sub.id}" data-action="toggle-subtask" data-task-id="${task.id}" data-sub-id="${sub.id}"${sub.done ? ' checked' : ''}><span>${escapeHtml(sub.title)}</span></label>`).join('')}</div>`
}

const getSyncBadgeMeta = () => {
  const status = firebaseLiveState.status
  const tag = getShortRoomTag()
  const suffix = tag ? ` · ${tag}` : ''
  if (status === 'live') return { label: `${t('syncBadgeLive')}${suffix}`, css: 'is-live' }
  if (status === 'syncing' || status === 'connecting') return { label: `${t('syncBadgeSyncing')}${suffix}`, css: '' }
  if (status === 'offline') {
    const pendingCount = getPendingOfflineCount()
    const offlineText = pendingCount > 0 ? t('syncBadgeOfflinePending', { count: pendingCount }) : t('syncBadgeOffline')
    return { label: `${offlineText}${suffix}`, css: pendingCount > 0 ? 'is-warn' : '' }
  }
  if (status === 'rules_blocked') return { label: t('syncBadgeRules'), css: 'is-warn' }
  if (status === 'error') return { label: t('syncBadgeError'), css: 'is-warn' }
  return { label: t('syncBadgeOff'), css: '' }
}

const renderSyncBadge = () => {
  const meta = getSyncBadgeMeta()
  return `<a class="sync-pill-link ${meta.css}" href="#/data" data-sync-badge>${escapeHtml(meta.label)}</a>`
}

/* ---------- App Shell ---------- */

const renderShell = ({ user, pageTitle, activePage, flashes, content }) => {
  const navLinks = getNavItems().map((item) => {
    const badge = item.hasPomoBadge
      ? `<span class="nav-badge" data-pomo-nav-badge${pomoState.running ? '' : ' hidden'}>${pomoState.running ? getPomoDisplayClock() : ''}</span>`
      : ''
    return `<a class="nav-link ${item.page === activePage ? 'active' : ''}" href="${item.href}"${item.page === activePage ? ' aria-current="page"' : ''}><span class="nav-icon">${item.icon}</span><span>${escapeHtml(item.label)}</span>${badge}</a>`
  }).join('')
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
        <span class="user-meta"><strong>${escapeHtml(shownName)}</strong><small data-sidebar-sync-sub>${escapeHtml(getShortRoomTag() ? t('syncedRoomSub', { room: getShortRoomTag() }) : t('savedOnDevice'))}</small></span>
      </div>
    </div>
  </aside>
  <main class="main-area">
    <header class="topbar">
      <button class="icon-button mobile-menu" type="button" data-action="open-menu" aria-label="${escapeHtml(t('openNav'))}">☰</button>
      <div class="breadcrumb"><span>${escapeHtml(t('breadcrumbRoot'))}</span><span class="crumb-slash">/</span><strong>${escapeHtml(pageTitle)}</strong></div>
      <div class="topbar-actions">
        ${renderSyncBadge()}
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
  const habits = getHabits(user.id)
  const pomoSettings = getPomoSettings()
  const today = todayKey()
  const total = tasks.length
  const completed = tasks.filter((task) => task.status === 'completed').length
  const activeTasks = tasks.filter((task) => task.status !== 'completed')
  const overdue = activeTasks.filter((task) => task.dueDate && task.dueDate < today).length
  const progress = total ? Math.round(completed / total * 100) : 0

  const focusToday = getFocusMinutesForDate(user.id, today)
  const habitStats = habits.map(computeHabitStats)
  const habitsDoneToday = habitStats.filter((item) => item.doneToday).length
  const bestStreak = habitStats.reduce((max, item) => Math.max(max, item.bestStreak), 0)

  const weekly = getWeeklyOverview(user.id)
  const maxBarScore = Math.max(1, ...weekly.map((day) => day.completedTasks * 20 + day.focusMinutes))
  const totalWeekFocus = weekly.reduce((sum, day) => sum + day.focusMinutes, 0)
  const totalHabitCheckins = habitStats.reduce((sum, item) => sum + item.totalCheckins, 0)
  const achievementScore = completed * 15 + totalWeekFocus + totalHabitCheckins * 10

  const nextUp = [...activeTasks].sort(compareByPinDuePriority).slice(0, 6)
  const deadlines = activeTasks
    .filter((task) => task.dueDate && task.dueDate >= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)

  const progressTitle = total === 0 ? t('progressZeroTitle') : progress === 100 ? t('progressDoneTitle') : t('progressMidTitle')
  const progressText = total === 0 ? t('progressZeroText') : t('progressMidText', { completed, total, overdue })

  const statCards = [
    { label: t('statAllTasks'), icon: '☷', value: total, note: t('statAllNote'), noteClass: '' },
    { label: t('statCompleted'), icon: '✓', value: completed, note: t('statCompletedNote', { percent: progress }), noteClass: ' positive' },
    { label: t('statFocusToday'), icon: '🍅', value: `${focusToday}m`, note: t('statFocusTodayNote', { goal: pomoSettings.dailyGoalMin }), noteClass: focusToday >= pomoSettings.dailyGoalMin ? ' positive' : '' },
    { label: t('statHabitsToday'), icon: '🔥', value: `${habitsDoneToday}/${habits.length}`, note: t('statHabitsTodayNote', { streak: bestStreak }), noteClass: '' }
  ].map((card) => `<article class="stat-card reveal"><div class="stat-top">${escapeHtml(card.label)} <span class="stat-icon">${card.icon}</span></div><div class="stat-value">${escapeHtml(String(card.value))}</div><div class="stat-note${card.noteClass}">${escapeHtml(card.note)}</div></article>`).join('')

  const weeklyBarsHtml = weekly.map((day) => {
    const score = day.completedTasks * 20 + day.focusMinutes
    const heightPct = score === 0 ? 5 : Math.max(12, Math.round(score / maxBarScore * 100))
    const shortDay = formatDate(day.dateKey, { weekday: 'short' })
    return `<div class="weekly-bar-col" title="${escapeHtml(day.dateKey)}: ${day.completedTasks} · ${day.focusMinutes}m">
      <span class="weekly-bar-val">${day.completedTasks || ''}</span>
      <div class="weekly-bar-track"><div class="weekly-bar-fill" style="height:${heightPct}%"></div></div>
      <span class="weekly-bar-label">${escapeHtml(shortDay)}</span>
    </div>`
  }).join('')

  const nextUpHtml = nextUp.length === 0
    ? renderEmptyState({ icon: '✦', title: escapeHtml(t('emptyNextTitle')), text: escapeHtml(t('emptyNextText')), action: `<a class="btn btn-primary" href="#/tasks/new">＋ ${escapeHtml(t('addFirstTaskBtn'))}</a>` })
    : `<div class="task-list">${nextUp.map((task) => {
      const subs = task.subtasks || []
      const subText = subs.length > 0 ? ` · ${t('subtasksProgress', { done: subs.filter((s) => s.done).length, total: subs.length })}` : ''
      return `<div class="task-item"><input class="task-check" id="task-check-${task.id}" name="task-check-${task.id}" type="checkbox" data-action="toggle-task" data-id="${task.id}" aria-label="${escapeHtml(t('markTaskCompletedAria', { title: task.title }))}"><div class="task-main"><span class="task-name">${task.pinned ? '<span class="pin-indicator">📌</span>' : ''}${escapeHtml(task.title)}</span><div class="task-meta"><span>${escapeHtml((getSubjectName(user.id, task.subjectId) || t('unassigned')) + subText)}</span><span>·</span><span class="pill pill-${task.priority}">${escapeHtml(t('priorityWithWord', { priority: priorityLabel(task.priority) }))}</span>${task.repeat !== 'none' ? `<span class="pill">↻ ${escapeHtml(repeatLabel(task.repeat))}</span>` : ''}</div></div><button class="icon-action" type="button" data-action="focus-task" data-id="${task.id}" title="${escapeHtml(t('startFocusOnTask'))}" aria-label="${escapeHtml(t('startFocusOnTask'))}">🍅</button><span class="task-date">${task.dueDate ? escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric' })) : escapeHtml(t('noDeadline'))}</span></div>`
    }).join('')}</div>`

  const deadlinesHtml = deadlines.length === 0
    ? renderEmptyState({ icon: '▦', title: escapeHtml(t('emptyDeadlinesTitle')), text: escapeHtml(t('emptyDeadlinesText')) })
    : deadlines.map((task) => {
      const diff = daysBetween(today, task.dueDate)
      const status = diff === 0 ? t('dueTodayLabel') : diff === 1 ? t('dueTomorrowLabel') : t('dueInDaysLabel', { days: diff })
      return `<div class="deadline-row"><div class="date-block"><strong>${escapeHtml(formatDate(task.dueDate, { day: '2-digit' }))}</strong><small>${escapeHtml(formatDate(task.dueDate, { month: 'short' }))}</small></div><div class="deadline-copy"><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('noSubject'))}${task.dueTime ? ` · ⏰ ${escapeHtml(task.dueTime)}` : ''}</small></div><div class="deadline-status">${escapeHtml(status)}</div></div>`
    }).join('')

  const shownFirstName = firstName(displayUserName(user))
  const todayWake = getWakeLog(today)
  const awakeBadgeHtml = renderAwakeBadge(todayWake.wakeTime)

  return `
${renderPageHeading({ eyebrow: `${escapeHtml(t('dashEyebrow'))} <span>✦</span>`, title: escapeHtml(t('dashGreeting', { name: shownFirstName })), text: escapeHtml(t('dashSubtitle')), action: `<div class="table-actions">${awakeBadgeHtml}<a class="btn btn-primary" href="#/tasks/new"><span>＋</span> ${escapeHtml(t('addStudyTask'))}</a></div>` })}
<section class="stats-grid">${statCards}</section>
<div class="dashboard-grid">
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('progressPanelTitle')), subtitle: escapeHtml(t('progressPanelSub')), side: `<a class="text-link" href="#/tasks">${escapeHtml(t('viewAllTasks'))} ${externalArrow()}</a>` })}
      <div class="progress-layout">
        <svg class="progress-ring" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(t('progressAria', { percent: progress }))}"><circle class="track" cx="50" cy="50" r="40"/><circle class="fill" cx="50" cy="50" r="40" stroke-dasharray="${PROGRESS_CIRCUMFERENCE}" stroke-dashoffset="${PROGRESS_CIRCUMFERENCE - (PROGRESS_CIRCUMFERENCE * progress / 100)}"/><text x="50" y="51">${progress}%</text></svg>
        <div class="progress-copy"><strong>${escapeHtml(progressTitle)}</strong><p>${escapeHtml(progressText)}</p><div class="mini-legend"><span><i class="legend-dot"></i>${escapeHtml(t('completedCount', { count: completed }))}</span><span><i class="legend-dot pending"></i>${escapeHtml(t('pendingCount', { count: activeTasks.length }))}</span></div></div>
      </div>
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('weeklyPanelTitle')), subtitle: escapeHtml(t('weeklyPanelSub')), side: `<span class="pill pill-progress">🏆 ${escapeHtml(t('achievementScoreLabel', { score: achievementScore }))}</span>` })}
      <div class="weekly-bars">${weeklyBarsHtml}</div>
      <div class="mini-legend" style="margin-top:12px"><span><i class="legend-dot"></i>${escapeHtml(t('weeklyTasksLegend'))}</span><span>🍅 ${escapeHtml(t('weeklyFocusLegend', { minutes: totalWeekFocus }))}</span></div>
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
      ${renderPanelHeader({ title: escapeHtml(t('reminderTitle')), subtitle: escapeHtml(t('reminderSub')), side: '<span class="stat-icon">🍅</span>' })}
      <div class="btn-wrap" style="margin-top:4px">
        <button class="btn btn-primary btn-small" type="button" data-action="wake-up-now">${escapeHtml(t('dashWakeShortcut'))}</button>
        <a class="btn btn-secondary btn-small" href="#/pomodoro">🍅 ${escapeHtml(t('startPomodoroBtn'))}</a>
        <a class="btn btn-secondary btn-small" href="#/matrix">⊞ ${escapeHtml(t('openMatrixBtn'))}</a>
        <a class="btn btn-secondary btn-small" href="#/habits">🔥 ${escapeHtml(t('openHabitsBtn'))}</a>
      </div>
    </section>
  </div>
</div>`
}

/* ---------- Tasks (Quick-Add, Smart Lists, Tags, Subtasks & Kanban) ---------- */

const getTaskStatusPresentation = (task) => {
  if (task.status === 'completed') return { css: 'pill-completed', label: t('statusCompleted') }
  if (isTaskOverdue(task)) return { css: 'pill-overdue', label: t('statusOverdue') }
  if (task.status === 'in_progress') return { css: 'pill-progress', label: t('statusInProgress') }
  return { css: '', label: t('statusPending') }
}

const renderTaskRow = (user, task) => {
  const overdue = isTaskOverdue(task)
  const completed = task.status === 'completed'
  const statusInfo = getTaskStatusPresentation(task)
  const toggleLabel = completed ? t('markPending') : t('markCompleted')
  const pinLabel = task.pinned ? t('unpinTask') : t('pinTask')
  const subs = task.subtasks || []
  const subSummary = subs.length > 0
    ? `<span class="pill">${escapeHtml(t('subtasksProgress', { done: subs.filter((s) => s.done).length, total: subs.length }))}</span>`
    : ''
  const focusBadge = task.focusMinutes > 0
    ? `<span class="pill">${escapeHtml(t('focusLoggedBadge', { minutes: task.focusMinutes }))}</span>`
    : ''
  const repeatBadge = task.repeat && task.repeat !== 'none'
    ? `<span class="pill">↻ ${escapeHtml(repeatLabel(task.repeat))}</span>`
    : ''

  return `<tr data-task-row data-status="${task.status}">
    <td>
      <span class="table-title">${task.pinned ? '<span class="pin-indicator">📌</span>' : ''}${escapeHtml(task.title)}</span>
      ${task.description ? `<span class="table-sub">${escapeHtml(truncate(task.description, 72))}</span>` : ''}
      <div class="tag-list">${repeatBadge}${subSummary}${focusBadge}</div>
      ${renderTagChips(task.tags)}
      ${renderInlineSubtasks(task)}
    </td>
    <td data-label="${escapeHtml(t('colSubject'))}">${escapeHtml(getSubjectName(user.id, task.subjectId) || '—')}</td>
    <td data-label="${escapeHtml(t('colDeadline'))}">${task.dueDate ? escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric', year: 'numeric' })) : escapeHtml(t('noDeadline'))}${task.dueTime ? `<span class="table-sub">⏰ ${escapeHtml(task.dueTime)}</span>` : ''}${overdue ? `<span class="table-sub" style="color:var(--error)">${escapeHtml(t('statusOverdue'))}</span>` : ''}</td>
    <td data-label="${escapeHtml(t('colPriority'))}"><span class="pill pill-${task.priority}">${escapeHtml(priorityLabel(task.priority))}</span></td>
    <td data-label="${escapeHtml(t('colStatus'))}"><span class="pill ${statusInfo.css}">${escapeHtml(statusInfo.label)}</span></td>
    <td><div class="table-actions">
      <button class="icon-action${task.pinned ? ' pinned' : ''}" type="button" data-action="pin-task" data-id="${task.id}" title="${escapeHtml(pinLabel)}" aria-label="${escapeHtml(pinLabel)}">📌</button>
      <button class="icon-action" type="button" data-action="focus-task" data-id="${task.id}" title="${escapeHtml(t('startFocusOnTask'))}" aria-label="${escapeHtml(t('startFocusOnTask'))}">🍅</button>
      ${task.dueDate ? `<a class="icon-action" href="${escapeHtml(buildGoogleCalendarTaskUrl(task))}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(t('addToGoogleCal'))}" aria-label="${escapeHtml(t('addToGoogleCal'))}">📅</a>` : ''}
      <button class="icon-action" type="button" data-action="toggle-task" data-id="${task.id}" title="${escapeHtml(toggleLabel)}" aria-label="${escapeHtml(toggleLabel)}">${completed ? '↶' : '✓'}</button>
      <a class="icon-action" href="#/tasks/${task.id}/edit" title="${escapeHtml(t('editTask'))}" aria-label="${escapeHtml(t('editTask'))}">✎</a>
      <button class="icon-action delete" type="button" data-action="delete-task" data-id="${task.id}" title="${escapeHtml(t('deleteTask'))}" aria-label="${escapeHtml(t('deleteTask'))}" data-confirm="${escapeHtml(t('confirmDeleteTask'))}">×</button>
    </div></td>
  </tr>`
}

const KANBAN_STAGE_ORDER = ['pending', 'in_progress', 'completed']

const renderKanbanCard = (user, task) => {
  const stageIdx = KANBAN_STAGE_ORDER.indexOf(task.status)
  const prevStage = stageIdx > 0 ? KANBAN_STAGE_ORDER[stageIdx - 1] : ''
  const nextStage = stageIdx < KANBAN_STAGE_ORDER.length - 1 ? KANBAN_STAGE_ORDER[stageIdx + 1] : ''
  const subs = task.subtasks || []

  return `<article class="kanban-card" draggable="true" data-kanban-task="${task.id}" data-task-row data-status="${task.status}">
    <div class="kanban-card-top">
      <span class="kanban-card-title">${task.pinned ? '<span class="pin-indicator">📌</span>' : ''}${escapeHtml(task.title)}</span>
      <span class="pill pill-${task.priority}">${escapeHtml(priorityLabel(task.priority))}</span>
    </div>
    <div class="kanban-card-meta">
      <span>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('unassigned'))}</span>
      ${task.dueDate ? `<span>· ${escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric' }))}${task.dueTime ? ` ${escapeHtml(task.dueTime)}` : ''}</span>` : ''}
      ${task.repeat !== 'none' ? `<span>· ↻ ${escapeHtml(repeatLabel(task.repeat))}</span>` : ''}
      ${subs.length > 0 ? `<span>· ${escapeHtml(t('subtasksProgress', { done: subs.filter((s) => s.done).length, total: subs.length }))}</span>` : ''}
      ${task.focusMinutes > 0 ? `<span>· 🍅 ${task.focusMinutes}m</span>` : ''}
    </div>
    ${renderTagChips(task.tags)}
    ${renderInlineSubtasks(task)}
    <div class="kanban-card-actions">
      <div class="table-actions">
        ${prevStage ? `<button class="icon-action" type="button" data-action="set-task-stage" data-id="${task.id}" data-stage="${prevStage}" title="${escapeHtml(t('movePrevStage'))}" aria-label="${escapeHtml(t('movePrevStage'))}">${backArrow()}</button>` : ''}
        ${nextStage ? `<button class="icon-action" type="button" data-action="set-task-stage" data-id="${task.id}" data-stage="${nextStage}" title="${escapeHtml(t('moveNextStage'))}" aria-label="${escapeHtml(t('moveNextStage'))}">${forwardArrow()}</button>` : ''}
      </div>
      <div class="table-actions">
        <button class="icon-action${task.pinned ? ' pinned' : ''}" type="button" data-action="pin-task" data-id="${task.id}" title="${escapeHtml(t('pinTask'))}" aria-label="${escapeHtml(t('pinTask'))}">📌</button>
        <button class="icon-action" type="button" data-action="focus-task" data-id="${task.id}" title="${escapeHtml(t('startFocusOnTask'))}" aria-label="${escapeHtml(t('startFocusOnTask'))}">🍅</button>
        <a class="icon-action" href="#/tasks/${task.id}/edit" title="${escapeHtml(t('editTask'))}" aria-label="${escapeHtml(t('editTask'))}">✎</a>
        <button class="icon-action delete" type="button" data-action="delete-task" data-id="${task.id}" title="${escapeHtml(t('deleteTask'))}" aria-label="${escapeHtml(t('deleteTask'))}" data-confirm="${escapeHtml(t('confirmDeleteTask'))}">×</button>
      </div>
    </div>
  </article>`
}

const renderKanbanBoard = (user, tasks) => {
  const columns = [
    { key: 'pending', title: t('statusPending') },
    { key: 'in_progress', title: t('statusInProgress') },
    { key: 'completed', title: t('statusCompleted') }
  ]
  return `<div class="kanban-grid">${columns.map((col) => {
    const colTasks = tasks.filter((task) => task.status === col.key)
    const cardsHtml = colTasks.length === 0
      ? `<p style="color:var(--muted);font-size:11px;text-align:center;margin:28px 0">${escapeHtml(t('kanbanEmptyCol'))}</p>`
      : colTasks.map((task) => renderKanbanCard(user, task)).join('')
    return `<div class="kanban-col" data-kanban-col="${col.key}">
      <div class="kanban-col-head"><span>${escapeHtml(col.title)}</span><span class="pill">${colTasks.length}</span></div>
      <div class="kanban-cards">${cardsHtml}</div>
    </div>`
  }).join('')}</div><div class="filter-empty" id="filterEmpty" hidden>${escapeHtml(t('filterEmpty'))}</div>`
}

const renderTasksPage = (user, filterState) => {
  const { subjectFilterId, search, status, smartList, tag, viewMode } = filterState
  const subjectFilter = subjectFilterId ? getSubject(user.id, subjectFilterId) : null
  const allUserTasks = getTasks(user.id).filter((task) => !subjectFilter || task.subjectId === subjectFilter.id)
  const availableTags = getAllTags(user.id)

  const smartTabsDef = [
    ['all', t('smartAll')],
    ['today', t('smartToday')],
    ['tomorrow', t('smartTomorrow')],
    ['week', t('smartWeek')],
    ['overdue', t('smartOverdue')],
    ['completed', t('smartCompleted')]
  ]

  const smartTabsHtml = `<div class="smart-tabs">${smartTabsDef.map(([key, label]) => {
    const cnt = allUserTasks.filter((task) => matchesSmartList(task, key)).length
    return `<button type="button" class="smart-tab${smartList === key ? ' active' : ''}" data-action="select-smart-list" data-smart="${key}">${escapeHtml(label)}<span class="tab-count">${cnt}</span></button>`
  }).join('')}</div>`

  const tasks = allUserTasks
    .filter((task) => matchesSmartList(task, smartList))
    .filter((task) => !tag || (task.tags || []).some((item) => item.toLowerCase() === tag.toLowerCase()))
    .sort(compareTaskList)

  const statusOptions = [
    ['all', t('filterAll')],
    ['pending', t('statusPending')],
    ['in_progress', t('statusInProgress')],
    ['completed', t('statusCompleted')]
  ].map(([value, label]) => `<option value="${value}"${value === status ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const tagOptions = [
    `<option value="">${escapeHtml(t('tagFilterAll'))}</option>`,
    ...availableTags.map((item) => `<option value="${escapeHtml(item)}"${item.toLowerCase() === (tag || '').toLowerCase() ? ' selected' : ''}>#${escapeHtml(item)}</option>`)
  ].join('')

  const subjectChip = subjectFilter
    ? `<a class="text-link" href="#/tasks" title="${escapeHtml(t('clearSubjectFilter'))}" aria-label="${escapeHtml(t('clearSubjectFilter'))} ${escapeHtml(subjectFilter.name)}">${escapeHtml(t('subjectChip', { name: subjectFilter.name }))}</a>`
    : ''

  const countLabel = tasks.length === 1 ? t('taskCountOne') : t('taskCountMany', { count: tasks.length })

  const permState = getNotificationPermissionState()
  const notifControl = permState === 'default'
    ? `<button class="btn btn-secondary" type="button" data-action="enable-notifications">${escapeHtml(t('enableRemindersBtn'))}</button>`
    : permState === 'granted'
      ? `<span class="pill pill-completed">${escapeHtml(t('remindersEnabledBadge'))}</span>`
      : ''

  const body = tasks.length === 0
    ? renderEmptyState({ icon: '☷', title: escapeHtml(t('emptyTasksTitle')), text: escapeHtml(t('emptyTasksText')), action: `<a class="btn btn-primary" href="#/tasks/new">＋ ${escapeHtml(t('addStudyTask'))}</a>` })
    : viewMode === 'kanban'
      ? renderKanbanBoard(user, tasks)
      : `<div class="table-wrap"><table class="data-table"><thead><tr><th>${escapeHtml(t('colTask'))}</th><th>${escapeHtml(t('colSubject'))}</th><th>${escapeHtml(t('colDeadline'))}</th><th>${escapeHtml(t('colPriority'))}</th><th>${escapeHtml(t('colStatus'))}</th><th>${escapeHtml(t('colActions'))}</th></tr></thead><tbody>${tasks.map((task) => renderTaskRow(user, task)).join('')}</tbody></table></div><div class="filter-empty" id="filterEmpty" hidden>${escapeHtml(t('filterEmpty'))}</div>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('tasksEyebrow')), title: escapeHtml(t('tasksTitle')), text: escapeHtml(t('tasksSubtitle')), action: `<div class="table-actions">${notifControl}${renderAddTaskButton()}</div>` })}
<section class="panel reveal">
  <form class="quick-add-box" data-form="quick-task" novalidate>
    <div class="quick-add-row">
      <input id="quick_task_input" name="quick_task_input" maxlength="180" placeholder="${escapeHtml(t('quickAddPlaceholder'))}" aria-label="${escapeHtml(t('quickAddBtn'))}" required>
      <button class="btn btn-primary" type="submit">＋ ${escapeHtml(t('quickAddBtn'))}</button>
    </div>
    <div class="quick-chips-row">
      <button type="button" class="quick-chip-btn" data-action="quick-set-date" data-offset="0">📅 ${escapeHtml(t('dueTodayLabel'))}</button>
      <button type="button" class="quick-chip-btn" data-action="quick-set-date" data-offset="1">📅 ${escapeHtml(t('dueTomorrowLabel'))}</button>
      <input class="quick-chip-input" id="quick_due_date" name="quick_due_date" type="date" aria-label="${escapeHtml(t('labelDeadline'))}">
      <input class="quick-chip-input" id="quick_due_time" name="quick_due_time" type="time" aria-label="${escapeHtml(t('labelDueTime'))}">
      <select class="quick-chip-input" id="quick_repeat" name="quick_repeat" aria-label="${escapeHtml(t('labelRepeat'))}">
        <option value="none">${escapeHtml(t('repeatNone'))}</option>
        <option value="daily">↻ ${escapeHtml(t('repeatDaily'))}</option>
        <option value="weekly">↻ ${escapeHtml(t('repeatWeekly'))}</option>
        <option value="monthly">↻ ${escapeHtml(t('repeatMonthly'))}</option>
      </select>
      <select class="quick-chip-input" id="quick_priority" name="quick_priority" aria-label="${escapeHtml(t('labelPriority'))}">
        <option value="medium">${escapeHtml(t('priorityMedium'))}</option>
        <option value="high">${escapeHtml(t('priorityHigh'))}</option>
        <option value="low">${escapeHtml(t('priorityLow'))}</option>
      </select>
      <label class="checkbox-row" for="quick_add_gcal" style="font-size:11px;margin-inline-start:auto">
        <input id="quick_add_gcal" name="quick_add_gcal" type="checkbox">
        <span>📅 ${escapeHtml(t('labelAddToGcalOnSave'))}</span>
      </label>
    </div>
  </form>
  ${smartTabsHtml}
  <div class="toolbar">
    <input class="toolbar-input" id="task-search" name="task-search" type="search" placeholder="${escapeHtml(t('searchPlaceholder'))}" aria-label="${escapeHtml(t('searchAria'))}" data-task-search value="${escapeHtml(search)}">
    <select id="task-filter" name="task-filter" data-task-filter aria-label="${escapeHtml(t('filterAria'))}">${statusOptions}</select>
    <select id="task-tag-filter" name="task-tag-filter" data-task-tag-filter aria-label="${escapeHtml(t('tagFilterAll'))}">${tagOptions}</select>
    ${subjectChip}
    <div class="view-switch" role="group">
      <button type="button" class="${viewMode !== 'kanban' ? 'active' : ''}" data-action="set-view-mode" data-view="list">☷ ${escapeHtml(t('viewList'))}</button>
      <button type="button" class="${viewMode === 'kanban' ? 'active' : ''}" data-action="set-view-mode" data-view="kanban">▥ ${escapeHtml(t('viewKanban'))}</button>
    </div>
    <span class="toolbar-count">${escapeHtml(countLabel)}</span>
  </div>
  ${body}
</section>`
}

const renderSubtaskEditRow = (sub = { title: '', done: false }, idx = 0) => `<div class="subtask-edit-row" data-subtask-edit-row>
  <input type="checkbox" name="subtask_done_${idx}" data-subtask-done${sub.done ? ' checked' : ''} aria-label="${escapeHtml(t('markCompleted'))}">
  <input type="text" name="subtask_title_${idx}" data-subtask-title maxlength="140" placeholder="${escapeHtml(t('placeholderSubtask'))}" aria-label="${escapeHtml(t('placeholderSubtask'))}" value="${escapeHtml(sub.title)}">
  <button class="icon-action delete" type="button" data-action="remove-subtask-row" aria-label="${escapeHtml(t('removeSubtaskAria'))}">×</button>
</div>`

const renderTaskForm = (user, task) => {
  const subjects = getSubjectsByName(user.id)
  const values = task || {
    title: '',
    description: '',
    subjectId: null,
    dueDate: '',
    dueTime: '',
    priority: 'medium',
    status: 'pending',
    repeat: 'none',
    pinned: false,
    tags: [],
    subtasks: []
  }

  const subjectOptions = subjects.map((subject) => `<option value="${subject.id}"${values.subjectId === subject.id ? ' selected' : ''}>${escapeHtml(subject.name)}</option>`).join('')
  const priorityOptions = [
    ['low', t('priorityOptLow')],
    ['medium', t('priorityOptMedium')],
    ['high', t('priorityOptHigh')]
  ].map(([value, label]) => `<option value="${value}"${values.priority === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const statusOptions = [
    ['pending', t('statusPending')],
    ['in_progress', t('statusInProgress')],
    ['completed', t('statusCompleted')]
  ].map(([value, label]) => `<option value="${value}"${values.status === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const repeatOptions = [
    ['none', t('repeatNone')],
    ['daily', t('repeatDaily')],
    ['weekly', t('repeatWeekly')],
    ['monthly', t('repeatMonthly')]
  ].map(([value, label]) => `<option value="${value}"${values.repeat === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const subjectHelp = subjects.length === 0
    ? `<span class="form-help">${escapeHtml(t('helpCreateSubjectPrefix'))}<a class="text-link" href="#/subjects/new">${escapeHtml(t('helpCreateSubjectLink'))}</a>${escapeHtml(t('helpCreateSubjectSuffix'))}</span>`
    : ''

  const subtaskRows = (values.subtasks && values.subtasks.length > 0 ? values.subtasks : [{ title: '', done: false }])
    .map((sub, idx) => renderSubtaskEditRow(sub, idx)).join('')

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('taskFormEyebrow')), title: escapeHtml(task ? t('editTaskHeading') : t('addTaskHeading')), text: escapeHtml(t('taskFormSubtitle')), action: `<a class="btn btn-secondary" href="#/tasks">${backArrow()} ${escapeHtml(t('backToTasks'))}</a>`, reveal: false })}
<section class="panel form-panel">
  <div data-form-errors></div>
  <form data-form="task" data-id="${task ? task.id : ''}" novalidate>
    <div class="form-grid">
      <div class="form-field full"><label for="title">${escapeHtml(t('labelTaskTitle'))}</label><input id="title" name="title" maxlength="180" placeholder="${escapeHtml(t('placeholderTaskTitle'))}" value="${escapeHtml(values.title)}" required></div>
      <div class="form-field full"><label for="description">${escapeHtml(t('labelNotes'))}</label><textarea id="description" name="description" maxlength="2000" placeholder="${escapeHtml(t('placeholderNotes'))}">${escapeHtml(values.description)}</textarea></div>
      <div class="form-field"><label for="subject_id">${escapeHtml(t('labelSubject'))}</label><select id="subject_id" name="subject_id"><option value="">${escapeHtml(t('noSubject'))}</option>${subjectOptions}</select>${subjectHelp}</div>
      <div class="form-field"><label for="priority">${escapeHtml(t('labelPriority'))}</label><select id="priority" name="priority">${priorityOptions}</select></div>
      <div class="form-field"><label for="due_date">${escapeHtml(t('labelDeadline'))}</label><input id="due_date" name="due_date" type="date" value="${escapeHtml(values.dueDate || '')}"></div>
      <div class="form-field"><label for="due_time">${escapeHtml(t('labelDueTime'))}</label><input id="due_time" name="due_time" type="time" value="${escapeHtml(values.dueTime || '')}"></div>
      <div class="form-field"><label for="status">${escapeHtml(t('labelStatus'))}</label><select id="status" name="status">${statusOptions}</select></div>
      <div class="form-field"><label for="repeat">${escapeHtml(t('labelRepeat'))}</label><select id="repeat" name="repeat">${repeatOptions}</select></div>
      <div class="form-field full"><label for="tags">${escapeHtml(t('labelTags'))}</label><input id="tags" name="tags" placeholder="${escapeHtml(t('placeholderTags'))}" value="${escapeHtml((values.tags || []).join(', '))}"></div>
      <div class="form-field full">
        <label>${escapeHtml(t('labelSubtasks'))}</label>
        <div class="subtask-builder" id="subtaskBuilder">${subtaskRows}</div>
        <div><button class="btn btn-secondary btn-small" type="button" data-action="add-subtask-row" style="margin-top:8px">＋ ${escapeHtml(t('addSubtaskBtn'))}</button></div>
      </div>
      <div class="form-field full">
        <label class="checkbox-row" for="pinned">
          <input id="pinned" name="pinned" type="checkbox"${values.pinned ? ' checked' : ''}>
          <span>📌 ${escapeHtml(t('labelPinnedTask'))}</span>
        </label>
      </div>
      <div class="form-field full">
        <label class="checkbox-row" for="add_to_gcal">
          <input id="add_to_gcal" name="add_to_gcal" type="checkbox">
          <span>📅 ${escapeHtml(t('labelAddToGcalOnSave'))}</span>
        </label>
      </div>
    </div>
    <div class="form-actions"><button class="btn btn-primary" type="submit">${escapeHtml(task ? t('saveChanges') : t('addTaskBtn'))}</button><a class="btn btn-secondary" href="#/tasks">${escapeHtml(t('cancel'))}</a></div>
  </form>
</section>`
}

/* ---------- Eisenhower Matrix (#/matrix) ---------- */

const renderMatrixPage = (user) => {
  const groups = groupTasksByEisenhower(getTasks(user.id))
  const quadrants = [
    { key: 'q1', css: 'matrix-q1', badge: 'Ⅰ', title: t('q1Title'), sub: t('q1Sub') },
    { key: 'q2', css: 'matrix-q2', badge: 'Ⅱ', title: t('q2Title'), sub: t('q2Sub') },
    { key: 'q3', css: 'matrix-q3', badge: 'Ⅲ', title: t('q3Title'), sub: t('q3Sub') },
    { key: 'q4', css: 'matrix-q4', badge: 'Ⅳ', title: t('q4Title'), sub: t('q4Sub') }
  ]

  const quadHtml = quadrants.map((quad) => {
    const items = [...groups[quad.key]].sort(compareByPinDuePriority)
    const listHtml = items.length === 0
      ? `<p style="color:var(--muted);font-size:11px;margin:22px 0;text-align:center">${escapeHtml(t('matrixEmptyQuad'))}</p>`
      : items.map((task) => {
        const moveOptions = quadrants.map((opt) => `<option value="${opt.key}"${opt.key === quad.key ? ' selected' : ''}>${opt.badge} · ${escapeHtml(opt.title)}</option>`).join('')
        return `<div class="matrix-item">
          <input class="task-check" id="matrix-check-${task.id}" name="matrix-check-${task.id}" type="checkbox" data-action="toggle-task" data-id="${task.id}" aria-label="${escapeHtml(t('markTaskCompletedAria', { title: task.title }))}">
          <div class="task-main">
            <a class="task-name" href="#/tasks/${task.id}/edit">${task.pinned ? '📌 ' : ''}${escapeHtml(task.title)}</a>
            <div class="task-meta">
              <span>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('unassigned'))}</span>
              ${task.dueDate ? `<span>· ${escapeHtml(formatDate(task.dueDate, { month: 'short', day: 'numeric' }))}</span>` : ''}
            </div>
          </div>
          <button class="icon-action" type="button" data-action="focus-task" data-id="${task.id}" title="${escapeHtml(t('startFocusOnTask'))}" aria-label="${escapeHtml(t('startFocusOnTask'))}">🍅</button>
          <select class="matrix-move-select" name="quad_move_${task.id}" data-matrix-move data-id="${task.id}" aria-label="${escapeHtml(t('moveQuadLabel'))}">${moveOptions}</select>
        </div>`
      }).join('')

    return `<section class="matrix-quad ${quad.css} reveal">
      <div class="matrix-head">
        <div><h3>${quad.badge} · ${escapeHtml(quad.title)}</h3><p>${escapeHtml(quad.sub)}</p></div>
        <span class="pill">${items.length}</span>
      </div>
      <div>${listHtml}</div>
    </section>`
  }).join('')

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('matrixEyebrow')), title: escapeHtml(t('matrixTitle')), text: escapeHtml(t('matrixSubtitle')), action: renderAddTaskButton() })}
<div class="matrix-grid">${quadHtml}</div>`
}

/* ---------- Pomodoro Focus & White Noise (#/pomodoro) ---------- */

const renderPomodoroPage = (user) => {
  const settings = getPomoSettings()
  const activeTasks = getTasks(user.id).filter((task) => task.status !== 'completed').sort(compareByPinDuePriority)
  const today = todayKey()
  const todayMinutes = getFocusMinutesForDate(user.id, today)
  const goalPct = Math.min(100, Math.round(todayMinutes / settings.dailyGoalMin * 100))
  const todaySessions = getFocusSessions(user.id)
    .filter((session) => (session.dateKey || session.completedAt?.slice(0, 10)) === today)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))

  const modes = [
    ['focus', t('pomoModeFocus')],
    ['short', t('pomoModeShort')],
    ['long', t('pomoModeLong')],
    ['stopwatch', t('pomoModeStopwatch')]
  ]

  const sounds = [
    ['off', t('pomoSoundOff')],
    ['piano', t('pomoSoundPiano')],
    ['lofi', t('pomoSoundLofi')],
    ['rain', t('pomoSoundRain')],
    ['brown', t('pomoSoundBrown')],
    ['binaural', t('pomoSoundBinaural')],
    ['fireplace', t('pomoSoundFireplace')]
  ]

  const taskOptions = [
    `<option value="">${escapeHtml(t('pomoGeneralFocus'))}</option>`,
    ...activeTasks.map((task) => `<option value="${task.id}"${pomoState.selectedTaskId === task.id ? ' selected' : ''}>${escapeHtml(task.title)}</option>`)
  ].join('')

  const dashOffset = POMO_RING_CIRCUMFERENCE - (POMO_RING_CIRCUMFERENCE * getPomoProgressFraction())
  const currentModeLabel = dictModeLabel(pomoState.mode)

  const historyHtml = todaySessions.length === 0
    ? `<p style="color:var(--muted);font-size:11px;margin:12px 0 0">${escapeHtml(t('pomoHistoryEmpty'))}</p>`
    : `<div class="pomo-log-list">${todaySessions.slice(0, 10).map((item) => {
      const modeLabel = item.mode === 'stopwatch'
        ? t('pomoStopwatchBadge')
        : (item.mode === 'habit' ? t('pomoHabitBadge') : (item.mode === 'manual' ? t('pomoManualBadge') : t('pomoTimerBadge')))
      return `<div class="pomo-log-row"><div><strong>${escapeHtml(item.taskTitle || t('pomoGeneralFocus'))}</strong><span class="table-sub">${escapeHtml(modeLabel)}</span></div><div class="table-actions"><span class="pill pill-completed">🍅 ${escapeHtml(t('pomoSessionItem', { minutes: item.durationMinutes }))}</span><button class="icon-action delete" type="button" data-action="delete-focus-session" data-id="${item.id}" title="${escapeHtml(t('deleteTask'))}" aria-label="${escapeHtml(t('deleteTask'))}" data-confirm="${escapeHtml(t('confirmDeleteFocusSession'))}">×</button></div></div>`
    }).join('')}</div>`

  const manualPresetsHtml = [15, 30, 45, 60]
    .map((mins) => `<button type="button" class="quick-chip-btn" data-action="manual-focus-preset" data-minutes="${mins}">+${mins}m</button>`)
    .join('')

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('pomoEyebrow')), title: escapeHtml(t('pomoTitle')), text: escapeHtml(t('pomoSubtitle')) })}
<div class="pomo-layout">
  <section class="panel reveal">
    <div class="pomo-center">
      <div class="pomo-modes">${modes.map(([key, label]) => `<button type="button" class="smart-tab${pomoState.mode === key ? ' active' : ''}" data-action="pomo-mode" data-mode="${key}">${escapeHtml(label)}</button>`).join('')}</div>
      <div class="pomo-ring-wrap">
        <svg class="pomo-svg" viewBox="0 0 200 200" aria-hidden="true">
          <circle class="track" cx="100" cy="100" r="90"/>
          <circle class="fill" data-pomo-ring cx="100" cy="100" r="90" stroke-dasharray="${POMO_RING_CIRCUMFERENCE}" stroke-dashoffset="${dashOffset}"/>
        </svg>
        <div class="pomo-clock-overlay">
          <div class="pomo-clock-digits" data-pomo-clock>${getPomoDisplayClock()}</div>
          <div class="pomo-clock-sub">${escapeHtml(currentModeLabel)}</div>
        </div>
      </div>
      <div class="pomo-controls">
        <button class="btn btn-primary" type="button" data-action="pomo-toggle">${pomoState.running ? `⏸ ${escapeHtml(t('pomoPause'))}` : `▶ ${escapeHtml(t('pomoStart'))}`}</button>
        <button class="btn btn-secondary" type="button" data-action="pomo-reset">↺ ${escapeHtml(t('pomoReset'))}</button>
        ${(pomoState.mode === 'focus' || pomoState.mode === 'stopwatch') ? `<button class="btn btn-secondary" type="button" data-action="pomo-finish">✓ ${escapeHtml(t('pomoFinishLog'))}</button>` : ''}
      </div>
      <div class="form-field" style="width:100%;max-width:410px;text-align:start">
        <label for="pomo_task_select">${escapeHtml(t('pomoLinkTaskLabel'))}</label>
        <select id="pomo_task_select" name="pomo_task_select" data-pomo-task>${taskOptions}</select>
      </div>
      <div style="margin-top:16px;width:100%;max-width:460px">
        <div style="font-size:11px;font-weight:700;color:var(--muted)">${escapeHtml(t('pomoSoundLabel'))}</div>
        <div class="sound-pills">${sounds.map(([key, label]) => `<button type="button" class="smart-tab${pomoState.sound === key ? ' active' : ''}" data-action="pomo-sound" data-sound="${key}">${escapeHtml(label)}</button>`).join('')}</div>
        <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:12px">
          <label for="pomo_volume" style="font-size:11px;color:var(--muted);font-weight:700">🔊 ${escapeHtml(t('pomoVolumeLabel'))}</label>
          <input id="pomo_volume" name="pomo_volume" type="range" min="0.05" max="1" step="0.05" value="${pomoState.volume}" data-pomo-volume style="max-width:160px;accent-color:var(--accent)">
        </div>
      </div>
    </div>
  </section>
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('pomoManualTitle')), subtitle: escapeHtml(t('pomoManualSub')) })}
      <div class="quick-chips-row" style="margin-top:0;margin-bottom:12px">${manualPresetsHtml}</div>
      <form data-form="manual-focus" novalidate>
        <div class="form-grid">
          <div class="form-field"><label for="manual_focus_min">${escapeHtml(t('labelManualMinutes'))}</label><input id="manual_focus_min" name="manual_focus_min" type="number" min="1" max="720" value="30" required></div>
          <div class="form-field"><label for="manual_focus_date">${escapeHtml(t('labelManualDate'))}</label><input id="manual_focus_date" name="manual_focus_date" type="date" value="${today}" required></div>
          <div class="form-field full"><label for="manual_focus_task">${escapeHtml(t('pomoLinkTaskLabel'))}</label><select id="manual_focus_task" name="manual_focus_task">${taskOptions}</select></div>
        </div>
        <div class="btn-wrap"><button class="btn btn-primary" type="submit">＋ ${escapeHtml(t('pomoManualSubmitBtn'))}</button></div>
      </form>
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('pomoTodayTitle')), subtitle: escapeHtml(t('pomoTodaySub', { done: todayMinutes, goal: settings.dailyGoalMin, percent: goalPct })) })}
      <div class="progress-line"><span data-progress="${goalPct}"></span></div>
      ${historyHtml}
    </section>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('pomoSettingsTitle')), subtitle: escapeHtml(t('pomoSettingsSub')) })}
      <form data-form="pomo-settings" novalidate>
        <div class="form-grid">
          <div class="form-field"><label for="focus_min">${escapeHtml(t('labelFocusMin'))}</label><input id="focus_min" name="focus_min" type="number" min="1" max="180" value="${settings.focusMin}" required></div>
          <div class="form-field"><label for="short_min">${escapeHtml(t('labelShortMin'))}</label><input id="short_min" name="short_min" type="number" min="1" max="60" value="${settings.shortBreakMin}" required></div>
          <div class="form-field"><label for="long_min">${escapeHtml(t('labelLongMin'))}</label><input id="long_min" name="long_min" type="number" min="1" max="90" value="${settings.longBreakMin}" required></div>
          <div class="form-field"><label for="daily_goal_min">${escapeHtml(t('labelDailyGoalMin'))}</label><input id="daily_goal_min" name="daily_goal_min" type="number" min="10" max="720" value="${settings.dailyGoalMin}" required></div>
        </div>
        <div class="btn-wrap"><button class="btn btn-secondary" type="submit">${escapeHtml(t('savePomoSettingsBtn'))}</button></div>
      </form>
    </section>
  </div>
</div>`
}

const dictModeLabel = (mode) => {
  if (mode === 'short') return t('pomoModeShort')
  if (mode === 'long') return t('pomoModeLong')
  if (mode === 'stopwatch') return t('pomoModeStopwatch')
  return t('pomoModeFocus')
}

/* ---------- Habit Tracker (#/habits) & TickTick-Style Habit Editor ---------- */

const getHabitSectionLabel = (section) => {
  if (section === 'morning') return t('habitSectionMorning')
  if (section === 'afternoon') return t('habitSectionAfternoon')
  if (section === 'night') return t('habitSectionNight')
  if (section === 'others' || !section) return t('habitSectionOthers')
  return section
}

const getHabitDayLetters = () => t('habitDayLetters').split(',')

const renderHabitReminderRow = (timeValue = '09:00', idx = 0) => `<div class="reminder-time-row" data-habit-reminder-row>
  <input type="time" name="habit_reminder_${idx}" data-habit-reminder-time value="${escapeHtml(timeValue)}" aria-label="${escapeHtml(t('habitReminderTitle'))}">
  <button class="icon-action delete" type="button" data-action="remove-habit-reminder" aria-label="${escapeHtml(t('removeSubtaskAria'))}">×</button>
</div>`

const renderHabitCopyPanel = (habitId, habitName, panelKey, defaultDate) => `<div data-copy-habit-panel="${escapeHtml(String(panelKey))}" hidden>
  <form data-form="copy-habit-date" data-id="${habitId}" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:10px" novalidate>
    <input type="date" name="copy_target_date" value="${escapeHtml(defaultDate)}" aria-label="${escapeHtml(t('copyHabitDateAria', { name: habitName }))}" style="flex:1;min-width:135px;padding:6px 8px;font-size:12px" required>
    <button class="btn btn-primary btn-small" type="submit">✓ ${escapeHtml(t('copyHabitSubmitBtn'))}</button>
  </form>
</div>`

const renderHabitCard = (habit) => {
  const clean = ensureHabitDefaults(habit)
  const stats = computeHabitStats(clean)
  const last7 = getLastNDaysKeys(7)
  const checkinSet = new Set(clean.checkins || [])
  const color = escapeHtml(clean.color)
  const today = todayKey()
  const scheduledToday = isHabitScheduledOnDate(clean, today)
  const todayLog = clean.logs?.[today] || ''

  const dayButtons = last7.map((dateKey) => {
    const checked = checkinSet.has(dateKey)
    const scheduled = isHabitScheduledOnDate(clean, dateKey)
    const dayShort = formatDate(dateKey, { weekday: 'short' })
    const dayNum = parseDateKey(dateKey).getDate()
    return `<button type="button" class="habit-day-btn${checked ? ' checked' : ''}" style="--habit-color:${color}${!scheduled && !checked ? ';opacity:.45' : ''}" data-action="toggle-habit-day" data-id="${clean.id}" data-date="${dateKey}" aria-label="${escapeHtml(t('toggleHabitDayAria', { name: clean.name, date: dateKey }))}" aria-pressed="${checked}">
      <span>${escapeHtml(dayShort)}</span>
      <strong>${checked ? '✓' : dayNum}</strong>
    </button>`
  }).join('')

  const sectionPill = `<span class="pill pill-progress">${escapeHtml(getHabitSectionLabel(clean.section))}</span>`
  const reminderPills = clean.reminders.map((time) => `<span class="pill">⏰ ${escapeHtml(time)}</span>`).join('')
  const goalPill = clean.goalType === 'amount'
    ? `<span class="pill">🎯 ${escapeHtml(String(clean.goalAmount))} ${escapeHtml(clean.goalUnit)}</span>`
    : ''
  const durationPill = clean.durationMinutes > 0
    ? `<span class="pill pill-completed">${escapeHtml(t('habitDurationBadge', { minutes: clean.durationMinutes }))}</span>`
    : ''
  const restPill = !scheduledToday ? `<span class="pill">${escapeHtml(t('habitNotScheduledToday'))}</span>` : ''
  const copiedTodayPill = clean.extraDates.includes(today)
    ? `<span class="pill pill-progress">${escapeHtml(t('habitCopiedTodayBadge'))}</span>`
    : ''

  return `<article class="habit-card reveal">
    <div class="habit-top">
      <div class="habit-icon" style="background:color-mix(in srgb, ${color} 15%, var(--surface));color:${color}">${escapeHtml(clean.icon)}</div>
      <div class="habit-info">
        <h3>${escapeHtml(clean.name)}</h3>
        <small>${escapeHtml(t('habitBestStreak', { count: stats.bestStreak, week: stats.doneLast7, target: clean.targetPerWeek }))}</small>
      </div>
      <span class="pill pill-medium">${escapeHtml(t('habitStreakBadge', { count: stats.currentStreak }))}</span>
    </div>
    <div class="habit-meta-pills">${sectionPill}${durationPill}${reminderPills}${goalPill}${copiedTodayPill}${restPill}</div>
    ${todayLog ? `<p style="margin:8px 0 0;font-size:11px;color:var(--muted)">📝 ${escapeHtml(todayLog)}</p>` : ''}
    <div class="habit-week">${dayButtons}</div>
    <div class="subject-actions">
      <a class="btn btn-secondary btn-small" href="#/habits/${clean.id}/edit">${escapeHtml(t('editBtn'))}</a>
      <button class="btn btn-secondary btn-small" type="button" data-action="toggle-habit-copy" data-panel="${clean.id}" aria-expanded="false" title="${escapeHtml(t('copyHabitToDateBtn'))}">📋 ${escapeHtml(t('copyHabitToDateBtn'))}</button>
      <a class="btn btn-secondary btn-small" href="${escapeHtml(buildGoogleCalendarHabitUrl(clean))}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(t('addToGoogleCal'))}">📅 ${escapeHtml(t('addToGoogleCal'))}</a>
      <button class="icon-action" type="button" data-action="export-habit-ics" data-id="${clean.id}" title="${escapeHtml(t('exportSingleHabitIcs'))}" aria-label="${escapeHtml(t('exportSingleHabitIcs'))}">⬇</button>
      <button class="icon-action delete" type="button" data-action="delete-habit" data-id="${clean.id}" style="margin-inline-start:auto" title="${escapeHtml(t('deleteTask'))}" aria-label="${escapeHtml(t('deleteSubjectAria', { name: clean.name }))}" data-confirm="${escapeHtml(t('confirmDeleteHabit'))}">×</button>
    </div>
    ${renderHabitCopyPanel(clean.id, clean.name, clean.id, scheduledToday ? addDaysToKey(today, 1) : today)}
  </article>`
}

const renderHabitsPage = (user) => {
  const habits = getHabits(user.id)
  const statsList = habits.map(computeHabitStats)
  const doneTodayCount = statsList.filter((item) => item.doneToday).length
  const longestStreak = statsList.reduce((max, item) => Math.max(max, item.bestStreak), 0)

  const summaryHtml = `<section class="stats-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('habitStatActive'))} <span class="stat-icon">✦</span></div><div class="stat-value">${habits.length}</div></article>
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('habitStatDoneToday'))} <span class="stat-icon">✓</span></div><div class="stat-value">${doneTodayCount}/${habits.length}</div></article>
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('habitStatBestStreak'))} <span class="stat-icon">🔥</span></div><div class="stat-value">${escapeHtml(t('daysUnit', { count: longestStreak }))}</div></article>
  </section>`

  const body = habits.length === 0
    ? `<section class="panel empty-state reveal"><div class="empty-illustration">🔥</div><h3>${escapeHtml(t('emptyHabitsTitle'))}</h3><p>${escapeHtml(t('emptyHabitsText'))}</p><a class="btn btn-primary" href="#/habits/new">＋ ${escapeHtml(t('addHabitBtn'))}</a></section>`
    : `<section class="habit-grid">${habits.map(renderHabitCard).join('')}</section>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('habitsEyebrow')), title: escapeHtml(t('habitsTitle')), text: escapeHtml(t('habitsSubtitle')), action: `<div class="table-actions"><button class="btn btn-secondary" type="button" data-action="export-habits-ics">${escapeHtml(t('exportIcsHabitsBtn'))}</button><a class="btn btn-secondary" href="#/summary">☀ ${escapeHtml(t('navSummary'))}</a><a class="btn btn-primary" href="#/habits/new">＋ ${escapeHtml(t('addHabitBtn'))}</a></div>` })}
${summaryHtml}
${body}`
}

const renderHabitForm = (habit) => {
  const values = ensureHabitDefaults(habit || {
    name: '',
    icon: '📚',
    color: SUBJECT_DEFAULT_COLOR,
    frequencyType: 'daily',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    targetPerWeek: 7,
    intervalDays: 2,
    goalType: 'all',
    goalAmount: 20,
    goalUnit: '',
    startDate: todayKey(),
    goalDays: 'forever',
    section: 'morning',
    reminders: [],
    autoLogPopup: false
  })

  const dayLetters = getHabitDayLetters()
  const dayCircles = [0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
    const selected = values.daysOfWeek.includes(dayIdx)
    return `<button type="button" class="day-circle-btn${selected ? ' selected' : ''}" data-action="toggle-habit-form-day" data-day-idx="${dayIdx}" aria-pressed="${selected}">${escapeHtml(dayLetters[dayIdx] || '')}</button>`
  }).join('')

  const weeklyOptions = [1, 2, 3, 4, 5, 6, 7]
    .map((num) => `<option value="${num}"${Number(values.targetPerWeek) === num ? ' selected' : ''}>${escapeHtml(t('targetDaysUnit', { days: num }))}</option>`).join('')

  const goalDaysPresets = [
    ['forever', t('habitGoalDaysForever')],
    ['7', t('habitGoalDaysN', { days: 7 })],
    ['21', t('habitGoalDaysN', { days: 21 })],
    ['30', t('habitGoalDaysN', { days: 30 })],
    ['66', t('habitGoalDaysN', { days: 66 })],
    ['100', t('habitGoalDaysN', { days: 100 })]
  ].map(([val, label]) => `<option value="${val}"${String(values.goalDays) === val ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')

  const allSections = ['morning', 'afternoon', 'night', 'others', ...getCustomHabitSections()]
  if (!allSections.includes(values.section)) allSections.push(values.section)
  const sectionPills = allSections.map((sec) => `<button type="button" class="section-pill-btn${values.section === sec ? ' active' : ''}" data-action="select-habit-section" data-section="${escapeHtml(sec)}">${escapeHtml(getHabitSectionLabel(sec))}</button>`).join('')

  const reminderRows = values.reminders.map((time, idx) => renderHabitReminderRow(time, idx)).join('')

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('habitsEyebrow')), title: escapeHtml(habit ? t('editHabitHeading') : t('createHabitHeading')), text: escapeHtml(t('habitFormSubtitle')), action: `<a class="btn btn-secondary" href="#/habits">${backArrow()} ${escapeHtml(t('backToHabits'))}</a>`, reveal: false })}
<div data-form-errors></div>
<form class="habit-editor-stack" data-form="habit" data-id="${habit ? habit.id : ''}" novalidate>
  <input type="hidden" name="habit_freq_type" id="habit_freq_type" value="${escapeHtml(values.frequencyType)}">
  <input type="hidden" name="habit_days" id="habit_days" value="${escapeHtml(values.daysOfWeek.join(','))}">
  <input type="hidden" name="habit_section" id="habit_section" value="${escapeHtml(values.section)}">

  <section class="habit-card-block">
    <div class="form-grid">
      <div class="form-field full"><label for="habit_name">${escapeHtml(t('labelHabitName'))}</label><input id="habit_name" name="habit_name" maxlength="80" placeholder="${escapeHtml(t('placeholderHabitName'))}" value="${escapeHtml(values.name)}" required></div>
      <div class="form-field"><label for="habit_icon">${escapeHtml(t('labelHabitIcon'))}</label><input id="habit_icon" name="habit_icon" maxlength="4" value="${escapeHtml(values.icon)}"></div>
      <div class="form-field"><label for="habit_color">${escapeHtml(t('labelSubjectColor'))}</label><input id="habit_color" name="habit_color" type="color" value="${escapeHtml(values.color)}" style="padding:5px;max-width:100px"></div>
    </div>
  </section>

  <section class="habit-card-block">
    <div class="habit-block-head"><h3>${escapeHtml(t('habitFreqTitle'))}</h3></div>
    <div class="freq-tabs" role="tablist">
      <button type="button" class="freq-tab${values.frequencyType === 'daily' ? ' active' : ''}" data-action="select-habit-freq" data-freq="daily" role="tab">${escapeHtml(t('habitFreqDaily'))}</button>
      <button type="button" class="freq-tab${values.frequencyType === 'weekly' ? ' active' : ''}" data-action="select-habit-freq" data-freq="weekly" role="tab">${escapeHtml(t('habitFreqWeekly'))}</button>
      <button type="button" class="freq-tab${values.frequencyType === 'interval' ? ' active' : ''}" data-action="select-habit-freq" data-freq="interval" role="tab">${escapeHtml(t('habitFreqInterval'))}</button>
    </div>
    <div data-freq-pane="daily"${values.frequencyType === 'daily' ? '' : ' hidden'}>
      <div class="day-circle-row">${dayCircles}</div>
    </div>
    <div data-freq-pane="weekly"${values.frequencyType === 'weekly' ? '' : ' hidden'}>
      <div class="form-field"><label for="habit_target">${escapeHtml(t('labelHabitTarget'))}</label><select id="habit_target" name="habit_target">${weeklyOptions}</select></div>
    </div>
    <div data-freq-pane="interval"${values.frequencyType === 'interval' ? '' : ' hidden'}>
      <div class="form-field"><label for="habit_interval">${escapeHtml(t('habitIntervalLabel'))}</label><input id="habit_interval" name="habit_interval" type="number" min="2" max="30" value="${values.intervalDays}"></div>
    </div>
  </section>

  <section class="habit-card-block">
    <div class="setting-list-row">
      <label for="habit_goal_type">${escapeHtml(t('habitGoalLabel'))}</label>
      <div class="setting-list-control">
        <select id="habit_goal_type" name="habit_goal_type" data-habit-goal-type>
          <option value="all"${values.goalType === 'all' ? ' selected' : ''}>${escapeHtml(t('habitGoalAll'))}</option>
          <option value="amount"${values.goalType === 'amount' ? ' selected' : ''}>${escapeHtml(t('habitGoalAmount'))}</option>
        </select>
      </div>
    </div>
    <div class="setting-list-row" data-habit-goal-amount-row${values.goalType === 'amount' ? '' : ' hidden'}>
      <label for="habit_goal_amount">${escapeHtml(t('habitGoalAmount'))}</label>
      <div class="setting-list-control">
        <input id="habit_goal_amount" name="habit_goal_amount" type="number" min="1" max="9999" style="width:90px" placeholder="${escapeHtml(t('habitGoalAmountPlaceholder'))}" value="${values.goalAmount}">
        <input id="habit_goal_unit" name="habit_goal_unit" maxlength="24" style="width:130px" placeholder="${escapeHtml(t('habitGoalUnitPlaceholder'))}" value="${escapeHtml(values.goalUnit)}">
      </div>
    </div>
    <div class="setting-list-row">
      <label for="habit_duration_min">${escapeHtml(t('habitDurationLabel'))}</label>
      <div class="setting-list-control">
        <input id="habit_duration_min" name="habit_duration_min" type="number" min="0" max="480" style="width:110px" placeholder="${escapeHtml(t('habitDurationPlaceholder'))}" value="${values.durationMinutes || 0}">
      </div>
    </div>
    <div class="setting-list-row">
      <label for="habit_start_date">${escapeHtml(t('habitStartDateLabel'))}</label>
      <div class="setting-list-control">
        <input id="habit_start_date" name="habit_start_date" type="date" value="${escapeHtml(values.startDate)}">
      </div>
    </div>
    <div class="setting-list-row">
      <label for="habit_goal_days">${escapeHtml(t('habitGoalDaysLabel'))}</label>
      <div class="setting-list-control">
        <select id="habit_goal_days" name="habit_goal_days">${goalDaysPresets}</select>
      </div>
    </div>
  </section>

  <section class="habit-card-block">
    <div class="habit-block-head">
      <h3>${escapeHtml(t('habitSectionTitle'))}</h3>
      <button class="icon-action" type="button" data-action="add-habit-section" title="+" aria-label="${escapeHtml(t('habitAddSectionPrompt'))}">＋</button>
    </div>
    <div class="section-pills-row" id="habitSectionPills">${sectionPills}</div>
  </section>

  <section class="habit-card-block">
    <div class="habit-block-head"><h3>${escapeHtml(t('habitReminderTitle'))}</h3></div>
    <div class="reminder-chip-list" id="habitReminderList">${reminderRows}</div>
    <p id="habitReminderEmptyHint" style="margin:0 0 8px;font-size:11px;color:var(--muted)"${values.reminders.length === 0 ? '' : ' hidden'}>${escapeHtml(t('habitReminderEmpty'))}</p>
    <button class="text-link" type="button" style="border:0;background:transparent;padding:4px 0;font-size:13px" data-action="add-habit-reminder">${escapeHtml(t('habitReminderAdd'))}</button>
  </section>

  <section class="habit-card-block">
    <label class="toggle-switch-row" for="habit_auto_log">
      <span style="font-size:13px;font-weight:700">${escapeHtml(t('habitAutoLogLabel'))}</span>
      <span class="toggle-switch">
        <input id="habit_auto_log" name="habit_auto_log" type="checkbox"${values.autoLogPopup ? ' checked' : ''}>
        <span class="toggle-slider"></span>
      </span>
    </label>
  </section>

  <button class="btn btn-primary habit-save-full" type="submit">${escapeHtml(t('habitSaveBtn'))}</button>
</form>`
}

/* ---------- Daily Summary & Wake-Up Routine (#/summary) ---------- */

const renderSummaryHabitRow = (habit, today, prefix = 'sum') => {
  const clean = ensureHabitDefaults(habit)
  const done = (clean.checkins || []).includes(today)
  const logNote = clean.logs?.[today] || ''
  return `<div class="summary-check-item${done ? ' is-done' : ''}">
    <input class="task-check" id="${prefix}-hab-${clean.id}" name="${prefix}-hab-${clean.id}" type="checkbox" data-action="toggle-habit-day" data-id="${clean.id}" data-date="${today}"${done ? ' checked' : ''} aria-label="${escapeHtml(clean.name)}">
    <span style="font-size:18px">${escapeHtml(clean.icon)}</span>
    <div class="task-main">
      <strong>${escapeHtml(clean.name)}</strong>
      <div class="task-meta">
        <span>${escapeHtml(getHabitSectionLabel(clean.section))}</span>
        ${clean.durationMinutes > 0 ? `<span>· ${escapeHtml(t('habitDurationBadge', { minutes: clean.durationMinutes }))}</span>` : ''}
        ${clean.reminders.length > 0 ? `<span>· ⏰ ${escapeHtml(clean.reminders.join(', '))}</span>` : ''}
        ${logNote ? `<span>· 📝 ${escapeHtml(logNote)}</span>` : ''}
      </div>
    </div>
  </div>`
}

const renderSummaryTaskRow = (user, task, today, showScheduledDay = false, prefix = 'sum') => {
  const isOverdue = task.status !== 'completed' && Boolean(task.dueDate) && task.dueDate < today
  const scheduledText = task.dueDate
    ? formatDate(task.dueDate, { weekday: 'long', month: 'short', day: 'numeric' })
    : t('noDeadline')
  return `<div class="summary-check-item${task.status === 'completed' ? ' is-done' : ''}">
    <input class="task-check" id="${prefix}-task-${task.id}" name="${prefix}-task-${task.id}" type="checkbox" data-action="toggle-task" data-id="${task.id}"${task.status === 'completed' ? ' checked' : ''} aria-label="${escapeHtml(task.title)}">
    <div class="task-main">
      <strong>${task.pinned ? '📌 ' : ''}${escapeHtml(task.title)}</strong>
      <div class="task-meta">
        <span>${escapeHtml(getSubjectName(user.id, task.subjectId) || t('unassigned'))}</span>
        <span>·</span>
        <span class="pill pill-${task.priority}">${escapeHtml(priorityLabel(task.priority))}</span>
        ${isOverdue ? `<span class="pill pill-overdue">${escapeHtml(t('statusOverdue'))}</span>` : ''}
        ${showScheduledDay ? `<span class="pill">${escapeHtml(t('summaryScheduledFor', { day: scheduledText }))}</span>` : ''}
      </div>
    </div>
  </div>`
}

const renderSummaryPage = (user, wakeExpanded = false) => {
  const today = todayKey()
  const wakeLog = getWakeLog(today)
  const allTasks = getTasks(user.id)
  const allHabits = getHabits(user.id).map(ensureHabitDefaults)
  const sectionOrder = { morning: 0, afternoon: 1, night: 2, others: 3 }
  const scheduledTodayHabits = allHabits
    .filter((habit) => isHabitScheduledOnDate(habit, today))
    .sort((a, b) => (sectionOrder[a.section] ?? 4) - (sectionOrder[b.section] ?? 4))

  const morningHabits = scheduledTodayHabits.filter((habit) => habit.section === 'morning')
  const habitsDoneToday = scheduledTodayHabits.filter((habit) => (habit.checkins || []).includes(today))
  const habitsNotDoneToday = scheduledTodayHabits.filter((habit) => !(habit.checkins || []).includes(today))

  const todayTasks = allTasks
    .filter((task) => task.status !== 'completed' && task.dueDate === today)
    .sort(compareByPinDuePriority)
  const deferredTasks = allTasks
    .filter((task) => task.status !== 'completed' && task.dueDate && task.dueDate !== today)
    .sort(compareByPinDuePriority)
  const remainingTodayAndOverdueTasks = allTasks
    .filter((task) => task.status !== 'completed' && task.dueDate && task.dueDate <= today)
    .sort(compareByPinDuePriority)
  const completedTodayTasks = allTasks.filter((task) => task.status === 'completed' && task.completedAt?.slice(0, 10) === today)

  const focusToday = getFocusMinutesForDate(user.id, today)
  const focusGoal = getPomoSettings().dailyGoalMin

  const totalItemsToday = scheduledTodayHabits.length + remainingTodayAndOverdueTasks.length + completedTodayTasks.length
  const doneItemsToday = habitsDoneToday.length + completedTodayTasks.length
  const dailyPct = totalItemsToday > 0 ? Math.round(doneItemsToday / totalItemsToday * 100) : 0

  const showWakeRoutine = Boolean(wakeExpanded || wakeLog.wakeTime)
  const wakeButtonText = wakeLog.wakeTime
    ? t('wakeBtnDone', { time: wakeLog.wakeTime })
    : t('wakeBtnIdle')

  const wakeRoutineHtml = showWakeRoutine
    ? `<div class="wake-checklist-box">
        <div class="summary-subhead" style="margin-top:0">${escapeHtml(t('wakeChecklistTitle'))} (${morningHabits.length})</div>
        ${morningHabits.length === 0
          ? `<p style="margin:0;font-size:12px;color:var(--muted)">${escapeHtml(t('wakeChecklistEmpty'))}</p>`
          : morningHabits.map((h) => renderSummaryHabitRow(h, today, 'wake')).join('')}
      </div>`
    : ''

  const allTodayHabitsHtml = scheduledTodayHabits.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoHabitsToday'))}</p>`
    : scheduledTodayHabits.map((h) => renderSummaryHabitRow(h, today, 'start')).join('')

  const todayTasksHtml = todayTasks.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoTasksToday'))}</p>`
    : todayTasks.map((task) => renderSummaryTaskRow(user, task, today, false, 'today')).join('')

  const deferredTasksHtml = deferredTasks.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoDeferred'))}</p>`
    : deferredTasks.map((task) => renderSummaryTaskRow(user, task, today, true, 'def')).join('')

  const doneTodayTasksHtml = completedTodayTasks.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoCompletedToday'))}</p>`
    : completedTodayTasks.map((task) => renderSummaryTaskRow(user, task, today, false, 'done')).join('')

  const doneTodayHabitsHtml = habitsDoneToday.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoHabitsDoneYet'))}</p>`
    : habitsDoneToday.map((h) => renderSummaryHabitRow(h, today, 'done')).join('')

  const notDoneTasksHtml = remainingTodayAndOverdueTasks.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryAllTasksDone'))}</p>`
    : remainingTodayAndOverdueTasks.map((task) => renderSummaryTaskRow(user, task, today, true, 'rem')).join('')

  const notDoneHabitsHtml = habitsNotDoneToday.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryAllHabitsDone'))}</p>`
    : habitsNotDoneToday.map((h) => renderSummaryHabitRow(h, today, 'rem')).join('')

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('summaryEyebrow')), title: escapeHtml(t('summaryTitle')), text: escapeHtml(t('summarySubtitle')), action: `<div class="table-actions"><a class="btn btn-secondary btn-small" href="#/history">⏱ ${escapeHtml(t('navHistory'))}</a><span class="pill pill-completed">🏆 ${escapeHtml(t('summaryDailyScoreLabel', { percent: dailyPct }))}</span></div>` })}

<section class="wake-hero reveal">
  <div class="wake-hero-top">
    <div>
      <h2>${escapeHtml(t('wakeCardTitle'))}</h2>
      <p>${escapeHtml(t('wakeCardSub'))}</p>
      ${wakeLog.wakeTime ? `<div style="margin-top:8px">${renderAwakeBadge(wakeLog.wakeTime)}</div>` : ''}
    </div>
    <button class="btn btn-primary" type="button" data-action="wake-up-now">${escapeHtml(wakeButtonText)}</button>
  </div>
  <form data-form="wake-time" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:14px" novalidate>
    <label for="wake_time_input" style="font-size:12px;font-weight:700;color:var(--muted)">${escapeHtml(t('wakeTimeLabel'))}:</label>
    <input id="wake_time_input" name="wake_time_input" type="time" value="${escapeHtml(wakeLog.wakeTime || currentTimeHHMM())}" style="min-height:36px;padding:6px 10px;border:1px solid var(--border);border-radius:9px;background:var(--surface);color:var(--text)" required>
    <button class="btn btn-secondary btn-small" type="submit">${escapeHtml(t('saveWakeTimeBtn'))}</button>
  </form>
  ${wakeRoutineHtml}
</section>

<div class="summary-grid">
  <section class="panel reveal">
    ${renderPanelHeader({ title: escapeHtml(t('startOfDayTitle')), subtitle: escapeHtml(t('startOfDaySub')) })}
    <div class="summary-subhead">${escapeHtml(t('summaryTodayHabitsTitle', { count: scheduledTodayHabits.length }))}</div>
    ${allTodayHabitsHtml}
    <div class="summary-subhead">${escapeHtml(t('summaryTodayTasksTitle', { count: todayTasks.length }))}</div>
    ${todayTasksHtml}
    <div class="summary-subhead">${escapeHtml(t('summaryDeferredTasksTitle', { count: deferredTasks.length }))}</div>
    ${deferredTasksHtml}
  </section>

  <section class="panel reveal">
    ${renderPanelHeader({ title: escapeHtml(t('endOfDayTitle')), subtitle: escapeHtml(t('endOfDaySub')) })}
    <div class="habit-meta-pills" style="margin-top:0;margin-bottom:12px">
      <span class="pill pill-completed">${escapeHtml(t('summaryHabitsDoneLabel', { done: habitsDoneToday.length, total: scheduledTodayHabits.length }))}</span>
      <span class="pill pill-progress">🍅 ${escapeHtml(t('summaryFocusTodayLabel', { done: focusToday, goal: focusGoal }))}</span>
    </div>
    <div class="summary-subhead">${escapeHtml(t('summaryDoneTodayTitle'))} — ${escapeHtml(t('navTasks'))} (${completedTodayTasks.length})</div>
    ${doneTodayTasksHtml}
    <div class="summary-subhead">${escapeHtml(t('summaryDoneTodayTitle'))} — ${escapeHtml(t('navHabits'))} (${habitsDoneToday.length})</div>
    ${doneTodayHabitsHtml}
    <div class="summary-subhead">${escapeHtml(t('summaryNotDoneTodayTitle'))} — ${escapeHtml(t('navTasks'))} (${remainingTodayAndOverdueTasks.length})</div>
    ${notDoneTasksHtml}
    <div class="summary-subhead">${escapeHtml(t('summaryNotDoneTodayTitle'))} — ${escapeHtml(t('navHabits'))} (${habitsNotDoneToday.length})</div>
    ${notDoneHabitsHtml}
    <form data-form="evening-note" style="margin-top:16px" novalidate>
      <div class="form-field">
        <label for="evening_note">${escapeHtml(t('summaryEveningNoteLabel'))}</label>
        <textarea id="evening_note" name="evening_note" maxlength="1000" placeholder="${escapeHtml(t('summaryEveningNotePlaceholder'))}">${escapeHtml(wakeLog.eveningNote || '')}</textarea>
      </div>
      <div class="btn-wrap" style="margin-top:10px">
        <button class="btn btn-secondary" type="submit">${escapeHtml(t('summarySaveNoteBtn'))}</button>
      </div>
    </form>
  </section>
</div>`
}

/* ---------- Daily Activity Log & Past Days Archive (#/history) ---------- */

const renderHistoryPage = (user, selectedDate = todayKey(), category = 'all') => {
  const dateKey = isValidDateKey(selectedDate) ? selectedDate : todayKey()
  const archive = getDayArchive(user.id, dateKey)
  const prevDay = addDaysToKey(dateKey, -1)
  const nextDay = addDaysToKey(dateKey, 1)
  const today = todayKey()
  const prettyDate = formatDate(dateKey, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  const last14 = getLastNDaysKeys(14)
  const allLogs = getActivityLog(user.id)
  const activeDatesSet = new Set([
    ...allLogs.map((e) => e.dateKey),
    ...getFocusSessions(user.id).map((s) => s.dateKey || s.completedAt?.slice(0, 10)),
    ...getTasks(user.id).filter((t) => t.completedAt).map((t) => t.completedAt.slice(0, 10)),
    ...getHabits(user.id).flatMap((h) => h.checkins || [])
  ])

  const stripHtml = `<div class="day-strip">${last14.map((dKey) => {
    const dayShort = formatDate(dKey, { weekday: 'short' })
    const dayNum = parseDateKey(dKey).getDate()
    const isActive = dKey === dateKey
    const hasActivity = activeDatesSet.has(dKey)
    return `<a class="day-strip-btn${isActive ? ' active' : ''}${hasActivity ? ' has-activity' : ''}" href="#/history?date=${dKey}" aria-label="${escapeHtml(dKey)}">
      <span>${escapeHtml(dayShort)}</span>
      <strong>${dayNum}</strong>
      <span class="strip-dot"></span>
    </a>`
  }).join('')}</div>`

  const navControls = `<div class="history-nav-bar">
    <a class="btn btn-secondary btn-small" href="#/history?date=${prevDay}" aria-label="${escapeHtml(t('historyPrevDay'))}">${backArrow()}</a>
    <input type="date" id="history_date_picker" name="history_date_picker" data-history-date value="${dateKey}" aria-label="${escapeHtml(t('historyPickDateAria'))}">
    <a class="btn btn-secondary btn-small" href="#/history">${escapeHtml(t('todayBtn'))}</a>
    ${dateKey < today ? `<a class="btn btn-secondary btn-small" href="#/history?date=${nextDay}" aria-label="${escapeHtml(t('historyNextDay'))}">${forwardArrow()}</a>` : ''}
  </div>`

  const statsHtml = `<section class="stats-grid">
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('historyStatWake'))} <span class="stat-icon">☀️</span></div><div class="stat-value">${escapeHtml(archive.wakeLog.wakeTime || t('historyStatNotLogged'))}</div></article>
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('historyStatTasks'))} <span class="stat-icon">✓</span></div><div class="stat-value">${archive.completedTasks.length}</div></article>
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('historyStatHabits'))} <span class="stat-icon">🔥</span></div><div class="stat-value">${archive.completedHabits.length}/${archive.scheduledHabits.length}</div></article>
    <article class="stat-card reveal"><div class="stat-top">${escapeHtml(t('historyStatFocus'))} <span class="stat-icon">🍅</span></div><div class="stat-value">${archive.focusMinutes}m</div></article>
  </section>`

  const categories = [
    ['all', t('historyFilterAll')],
    ['tasks', t('historyFilterTasks')],
    ['habits', t('historyFilterHabits')],
    ['focus', t('historyFilterFocus')],
    ['routine', t('historyFilterRoutine')]
  ]
  const catTabsHtml = `<div class="smart-tabs">${categories.map(([key, label]) => {
    const cnt = key === 'all' ? archive.events.length : archive.events.filter((e) => e.category === key).length
    return `<button type="button" class="smart-tab${category === key ? ' active' : ''}" data-action="select-history-cat" data-cat="${key}">${escapeHtml(label)}<span class="tab-count">${cnt}</span></button>`
  }).join('')}</div>`

  const visibleEvents = category === 'all' ? archive.events : archive.events.filter((e) => e.category === category)
  const timelineHtml = visibleEvents.length === 0
    ? renderEmptyState({ icon: '⏱', title: escapeHtml(t('historyEmptyDay')), text: escapeHtml(prettyDate) })
    : `<div class="timeline-list">${visibleEvents.map((ev) => {
      const actionLabel = t(`act_${ev.type}`)
      const minsPill = ev.minutes > 0 ? ` <span class="pill pill-completed">+${ev.minutes}m</span>` : ''
      return `<div class="timeline-item">
        <span class="timeline-time">${escapeHtml(ev.time)}</span>
        <span class="timeline-icon">${escapeHtml(ev.icon)}</span>
        <div class="timeline-body">
          <strong>${escapeHtml(actionLabel)}: ${escapeHtml(ev.title)}${minsPill}</strong>
          ${ev.detail ? `<small>${escapeHtml(ev.detail)}</small>` : ''}
        </div>
      </div>`
    }).join('')}</div>`

  const sideNotesHtml = `
    ${archive.wakeLog.eveningNote ? `<section class="panel reveal">${renderPanelHeader({ title: escapeHtml(t('historyEveningNoteTitle')), subtitle: escapeHtml(prettyDate) })}<p style="margin:0;font-size:13px;white-space:pre-wrap">${escapeHtml(archive.wakeLog.eveningNote)}</p></section>` : ''}
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('summaryDoneTodayTitle')), subtitle: escapeHtml(prettyDate) })}
      <div class="summary-subhead">${escapeHtml(t('navTasks'))} (${archive.completedTasks.length})</div>
      ${archive.completedTasks.length === 0 ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoCompletedToday'))}</p>` : archive.completedTasks.map((tk) => `<div class="summary-check-item is-done"><span>✓</span><div class="task-main"><strong>${escapeHtml(tk.title)}</strong></div></div>`).join('')}
      <div class="summary-subhead">${escapeHtml(t('navHabits'))} (${archive.completedHabits.length})</div>
      ${archive.completedHabits.length === 0 ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('summaryNoHabitsDoneYet'))}</p>` : archive.completedHabits.map((h) => `<div style="margin-bottom:8px"><div class="summary-check-item is-done"><span>${escapeHtml(h.icon)}</span><div class="task-main"><strong>${escapeHtml(h.name)}</strong></div><button class="icon-action" type="button" data-action="toggle-habit-copy" data-panel="hist-done-${h.id}" aria-expanded="false" title="${escapeHtml(t('copyHabitToDateBtn'))}" aria-label="${escapeHtml(t('copyHabitToDateBtn'))}">📋</button></div>${renderHabitCopyPanel(h.id, h.name, `hist-done-${h.id}`, today)}</div>`).join('')}
      ${archive.missedHabits.length > 0 ? `<div class="summary-subhead">${escapeHtml(t('historyMissedHabitsTitle', { count: archive.missedHabits.length }))}</div>${archive.missedHabits.map((h) => `<div style="margin-bottom:8px"><div class="summary-check-item"><span>${escapeHtml(h.icon)}</span><div class="task-main"><strong>${escapeHtml(h.name)}</strong></div><div class="table-actions"><button class="btn btn-secondary btn-small" type="button" data-action="quick-copy-habit-today" data-id="${h.id}" title="${escapeHtml(t('copyHabitTodayQuick'))}">📋 ${escapeHtml(t('copyHabitTodayQuick'))}</button><button class="icon-action" type="button" data-action="toggle-habit-copy" data-panel="hist-${h.id}" aria-expanded="false" title="${escapeHtml(t('copyHabitToDateBtn'))}" aria-label="${escapeHtml(t('copyHabitToDateBtn'))}">📅</button></div></div>${renderHabitCopyPanel(h.id, h.name, `hist-${h.id}`, today)}</div>`).join('')}` : ''}
    </section>`

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('historyEyebrow')), title: escapeHtml(t('historyTitle')), text: escapeHtml(t('historySubtitle')), action: navControls })}
${stripHtml}
${statsHtml}
<div class="dashboard-grid">
  <section class="panel reveal">
    ${renderPanelHeader({ title: escapeHtml(t('historyTimelineTitle', { count: visibleEvents.length })), subtitle: escapeHtml(t('historyTimelineSub', { date: prettyDate })) })}
    ${catTabsHtml}
    ${timelineHtml}
  </section>
  <div>${sideNotesHtml}</div>
</div>`
}

/* ---------- Subjects ---------- */

const renderSubjectCard = (user, subject) => {
  const subjectTasks = getTasks(user.id).filter((task) => task.subjectId === subject.id)
  const count = subjectTasks.length
  const done = subjectTasks.filter((task) => task.status === 'completed').length
  const percent = count ? Math.round(done / count * 100) : 0
  const focusMin = getSubjectFocusMinutes(user.id, subject.id)
  const color = escapeHtml(subject.color)

  return `<article class="subject-card reveal">
    <div class="subject-color" style="--subject-color:${color};background:color-mix(in srgb, var(--subject-color) 14%, var(--surface));color:var(--subject-color)">▤</div>
    <h3>${escapeHtml(subject.name)}</h3>
    <p>${escapeHtml(subject.description || t('defaultSubjectDesc'))}</p>
    <div class="progress-line"><span data-progress="${percent}" style="background:${color}"></span></div>
    <div class="subject-stats"><span>${escapeHtml(t('subjectDoneStats', { done, count }))}${focusMin > 0 ? ` · ${escapeHtml(t('subjectFocusStats', { minutes: focusMin }))}` : ''}</span><strong>${percent}%</strong></div>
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
  const prefix = `${task.pinned ? '📌 ' : ''}${task.repeat && task.repeat !== 'none' ? '↻ ' : ''}`
  return `<a class="${classes}" href="#/tasks/${task.id}/edit" title="${escapeHtml(task.title)}">${prefix}${escapeHtml(task.title)}</a>`
}

const renderCalendar = (user, monthKey) => {
  const [year, month] = monthKey.split('-').map(Number)
  const firstOfMonth = new Date(year, month - 1, 1)
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7
  const gridStart = new Date(year, month - 1, 1 - mondayOffset)
  const today = todayKey()

  const tasksByDate = getTasks(user.id)
    .filter((task) => task.dueDate)
    .sort(compareByPinDuePriority)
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
${renderPageHeading({ eyebrow: escapeHtml(t('calendarEyebrow')), title: escapeHtml(t('calendarHeading')), text: escapeHtml(t('calendarSubtitle')), action: `<div class="table-actions"><button class="btn btn-secondary" type="button" data-action="export-all-ics">${escapeHtml(t('exportIcsAllBtn'))}</button>${renderAddTaskButton()}</div>` })}
<section class="panel reveal">
  ${renderPanelHeader({ title: escapeHtml(monthTitle), subtitle: escapeHtml(t('calendarPanelSub')), side: toolbar })}
  <div class="calendar-grid">${getWeekDays().map((day) => `<div class="calendar-day-name">${escapeHtml(day)}</div>`).join('')}${cells}</div>
  <div class="mini-legend" style="margin-top:15px"><span><i class="legend-dot"></i>${escapeHtml(t('legendPending'))}</span><span><i class="legend-dot" style="background:var(--success)"></i>${escapeHtml(t('legendCompleted'))}</span><span style="color:var(--error)">${escapeHtml(t('legendHigh'))}</span></div>
</section>`
}

/* ---------- Data, Export & Firebase Realtime Live Sync ---------- */

const renderDataPage = (user, isSyncBusy = false) => {
  const fbConfig = loadFirebaseConfig()
  const subjectsCount = getSubjects(user.id).length
  const tasksCount = getTasks(user.id).length
  const habitsCount = getHabits(user.id).length
  const isConfigured = Boolean(fbConfig.syncCode && fbConfig.roomId)
  const importMode = getPreferredImportMode()
  const badgeMeta = getSyncBadgeMeta()

  const statusPill = `<span class="pill ${firebaseLiveState.status === 'live' ? 'pill-completed' : (firebaseLiveState.status === 'rules_blocked' ? 'pill-overdue' : '')}" data-data-sync-pill>${escapeHtml(badgeMeta.label)}</span>`

  const lastSyncedText = fbConfig.lastSyncedAt
    ? t('lastSyncedLabel', { time: formatDateTime(fbConfig.lastSyncedAt) })
    : t('neverSyncedLabel')

  const disabledAttr = isSyncBusy ? ' disabled' : ''
  const editableProfileName = user.name === 'Student' ? '' : user.name

  const showRulesHelper = firebaseLiveState.status === 'rules_blocked' || !isConfigured
  const rulesHelperHtml = showRulesHelper
    ? `<div class="rules-alert">
        <strong>🔒 ${escapeHtml(t('rulesBlockedTitle'))}</strong>
        <p>${escapeHtml(t('rulesBlockedDesc'))}</p>
        <pre class="rules-code">${escapeHtml(FIREBASE_RULES_SNIPPET)}</pre>
        <div class="btn-wrap" style="margin-top:10px">
          <button class="btn btn-secondary btn-small" type="button" data-action="copy-firebase-rules">📋 ${escapeHtml(t('copyRulesBtn'))}</button>
          <a class="btn btn-secondary btn-small" href="https://console.firebase.google.com/project/study-flow-3c2ae/database/study-flow-3c2ae-default-rtdb/rules" target="_blank" rel="noopener noreferrer">${escapeHtml(t('openFirebaseRulesLink'))} ${externalArrow()}</a>
        </div>
      </div>`
    : ''

  return `
${renderPageHeading({ eyebrow: escapeHtml(t('dataEyebrow')), title: escapeHtml(t('dataTitle')), text: escapeHtml(t('dataSubtitle')) })}
<div data-form-errors></div>
<div class="data-grid">
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('fbPanelTitle')), subtitle: escapeHtml(t('fbPanelSub')), side: statusPill })}
      ${rulesHelperHtml}
      <form data-form="firebase-sync" novalidate>
        <div class="form-grid">
          <div class="form-field full">
            <label for="sync_code">${escapeHtml(t('labelSyncCode'))}</label>
            <div style="display:flex;gap:8px">
              <input id="sync_code" name="sync_code" type="password" dir="ltr" autocomplete="current-password" placeholder="${escapeHtml(t('placeholderSyncCode'))}" value="${escapeHtml(fbConfig.syncCode)}" required>
              <button class="btn btn-secondary" type="button" data-action="toggle-sync-code-vis" aria-label="${escapeHtml(t('showHideCodeAria'))}" title="${escapeHtml(t('showHideCodeAria'))}">👁</button>
            </div>
            <span class="form-help">${escapeHtml(t('helpSyncCode'))}</span>
          </div>
          <div class="form-field full">
            <label for="firebase_url">${escapeHtml(t('labelFirebaseUrl'))}</label>
            <input id="firebase_url" name="firebase_url" type="url" dir="ltr" autocomplete="off" value="${escapeHtml(fbConfig.dbUrl)}" required>
          </div>
        </div>
        <div class="btn-wrap">
          <button class="btn btn-primary" type="submit"${disabledAttr}>⚡ ${escapeHtml(t('connectLiveBtn'))}</button>
          ${isConfigured ? `<button class="btn btn-secondary" type="button" data-action="firebase-sync-now"${disabledAttr}>🔄 ${escapeHtml(t('syncNowBtn'))}</button>` : ''}
          ${isConfigured ? `<button class="btn btn-secondary" type="button" data-action="copy-pair-link"${disabledAttr}>📱 ${escapeHtml(t('copyPairLinkBtn'))}</button>` : ''}
          ${isConfigured ? `<button class="btn btn-danger" type="button" data-action="firebase-disconnect" data-confirm="${escapeHtml(t('confirmDisconnectSync'))}"${disabledAttr}>${escapeHtml(t('disconnectSyncBtn'))}</button>` : ''}
        </div>
      </form>
      <div class="sync-meta">
        <span>${escapeHtml(lastSyncedText)}</span>
      </div>
    </section>
  </div>
  <div>
    <section class="panel reveal">
      ${renderPanelHeader({ title: escapeHtml(t('backupPanelTitle')), subtitle: escapeHtml(t('backupPanelSub')) })}
      <p style="color:var(--muted);font-size:12px;margin:0 0 14px">${escapeHtml(t('summaryCounts', { subjects: subjectsCount, tasks: tasksCount, habits: habitsCount }))}</p>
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
        <button class="btn btn-secondary" type="button" data-action="export-all-ics">${escapeHtml(t('exportIcsAllBtn'))}</button>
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
</div>
${renderBackupVaultPanel(isSyncBusy)}`
}

const renderBackupVaultPanel = (isSyncBusy = false) => {
  const cloudList = getCachedCloudBackups()
  const localList = getLocalSafetySnapshots()
  const disabledAttr = isSyncBusy ? ' disabled' : ''

  const cloudHtml = cloudList.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('noCloudBackupsYet'))}</p>`
    : `<div class="pomo-log-list">${cloudList.map((item) => `<div class="pomo-log-row"><div><strong>📅 ${escapeHtml(item.dateKey)}</strong><span class="table-sub">${escapeHtml(t('summaryCounts', { subjects: item.subjectsCount, tasks: item.tasksCount, habits: item.habitsCount }))}</span></div><button class="btn btn-secondary btn-small" type="button" data-action="restore-cloud-backup" data-date="${escapeHtml(item.dateKey)}" data-confirm="${escapeHtml(t('confirmRestoreBackup'))}"${disabledAttr}>↺ ${escapeHtml(t('restoreBackupBtn'))}</button></div>`).join('')}</div>`

  const localHtml = localList.length === 0
    ? `<p style="font-size:12px;color:var(--muted);margin:0">${escapeHtml(t('noLocalSnapshotsYet'))}</p>`
    : `<div class="pomo-log-list">${localList.map((item) => `<div class="pomo-log-row"><div><strong>💾 ${escapeHtml(formatDateTime(item.savedAt))}</strong><span class="table-sub">${escapeHtml(t('summaryCounts', { subjects: item.subjectsCount, tasks: item.tasksCount, habits: item.habitsCount }))}</span></div><button class="btn btn-secondary btn-small" type="button" data-action="restore-local-snapshot" data-id="${escapeHtml(item.id)}" data-confirm="${escapeHtml(t('confirmRestoreBackup'))}"${disabledAttr}>↺ ${escapeHtml(t('restoreBackupBtn'))}</button></div>`).join('')}</div>`

  return `<section class="panel reveal" style="margin-top:20px">
    ${renderPanelHeader({
      title: escapeHtml(t('vaultPanelTitle')),
      subtitle: escapeHtml(t('vaultPanelSub')),
      side: `<div class="table-actions"><button class="btn btn-primary btn-small" type="button" data-action="save-cloud-backup"${disabledAttr}>☁ ${escapeHtml(t('saveCloudBackupNowBtn'))}</button><button class="btn btn-secondary btn-small" type="button" data-action="refresh-cloud-backups"${disabledAttr}>🔄 ${escapeHtml(t('refreshBackupsBtn'))}</button></div>`
    })}
    <div class="summary-grid">
      <div>
        <div class="summary-subhead" style="margin-top:0">${escapeHtml(t('cloudBackupsSubhead'))}</div>
        ${cloudHtml}
      </div>
      <div>
        <div class="summary-subhead" style="margin-top:0">${escapeHtml(t('localSnapshotsSubhead'))}</div>
        ${localHtml}
      </div>
    </div>
  </section>`
}
