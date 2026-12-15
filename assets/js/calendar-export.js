// Google Calendar direct links & RFC-5545 .ics file exporter with VALARM alerts

const ICS_WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

const escapeIcsText = (value) => String(value ?? '')
  .replace(/\\/g, '\\\\')
  .replace(/\r?\n/g, '\\n')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,')

const compactDate = (dateKey) => String(dateKey || todayKey()).replaceAll('-', '')

const buildLocalDateTimeParts = (dateKey, timeHHMM, addMinutes = 0) => {
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute] = timeHHMM.split(':').map(Number)
  const date = new Date(year, month - 1, day, hour, minute + addMinutes, 0)
  return `${date.getFullYear()}${padNumber(date.getMonth() + 1)}${padNumber(date.getDate())}T${padNumber(date.getHours())}${padNumber(date.getMinutes())}00`
}

const buildHabitRRule = (habit) => {
  const clean = ensureHabitDefaults(habit)
  const parts = []

  if (clean.frequencyType === 'daily') {
    const byDays = clean.daysOfWeek.map((idx) => ICS_WEEKDAYS[idx]).filter(Boolean)
    parts.push(byDays.length === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${byDays.join(',')}`)
  } else if (clean.frequencyType === 'interval') {
    parts.push(`FREQ=DAILY;INTERVAL=${clean.intervalDays}`)
  } else {
    parts.push('FREQ=WEEKLY')
  }

  if (clean.goalDays !== 'forever' && Number(clean.goalDays) > 0) {
    const untilKey = addDaysToKey(clean.startDate, Number(clean.goalDays) - 1)
    parts.push(`UNTIL=${compactDate(untilKey)}T235959`)
  }

  return parts.join(';')
}

const buildTaskRRule = (task) => {
  if (task.repeat === 'daily') return 'FREQ=DAILY'
  if (task.repeat === 'weekly') return 'FREQ=WEEKLY'
  if (task.repeat === 'monthly') return 'FREQ=MONTHLY'
  return ''
}

/* ---------- Direct Google Calendar URLs ---------- */

const buildGoogleCalendarHabitUrl = (habit) => {
  const clean = ensureHabitDefaults(habit)
  const startKey = clean.startDate || todayKey()
  const firstTime = clean.reminders[0] || ''
  const dates = firstTime
    ? `${buildLocalDateTimeParts(startKey, firstTime, 0)}/${buildLocalDateTimeParts(startKey, firstTime, 30)}`
    : `${compactDate(startKey)}/${compactDate(addDaysToKey(startKey, 1))}`

  const rrule = buildHabitRRule(clean)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${clean.icon} ${clean.name}`,
    dates,
    details: `${getHabitSectionLabel(clean.section)} · StudyFlow`,
    recur: `RRULE:${rrule}`
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

const buildGoogleCalendarTaskUrl = (task) => {
  const startKey = task.dueDate || todayKey()
  const dates = task.dueTime
    ? `${buildLocalDateTimeParts(startKey, task.dueTime, 0)}/${buildLocalDateTimeParts(startKey, task.dueTime, 30)}`
    : `${compactDate(startKey)}/${compactDate(addDaysToKey(startKey, 1))}`

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: task.title,
    dates,
    details: task.description ? `${task.description}\n\nStudyFlow` : 'StudyFlow'
  })
  const rrule = buildTaskRRule(task)
  if (rrule) params.set('recur', `RRULE:${rrule}`)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

/* ---------- RFC-5545 .ics Builder with Native Phone Alarms ---------- */

const buildVEvent = ({ uid, summary, description, dateKey, timeHHMM, rrule, withAlarm }) => {
  const stamp = nowIso().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`
  ]

  if (timeHHMM && isValidTimeKey(timeHHMM)) {
    lines.push(`DTSTART:${buildLocalDateTimeParts(dateKey, timeHHMM, 0)}`)
    lines.push(`DTEND:${buildLocalDateTimeParts(dateKey, timeHHMM, 30)}`)
  } else {
    lines.push(`DTSTART;VALUE=DATE:${compactDate(dateKey)}`)
    lines.push(`DTEND;VALUE=DATE:${compactDate(addDaysToKey(dateKey, 1))}`)
  }

  if (rrule) lines.push(`RRULE:${rrule}`)

  if (withAlarm) {
    lines.push(
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(summary)}`,
      'END:VALARM'
    )
  }

  lines.push('END:VEVENT')
  return lines.join('\r\n')
}

const buildIcsCalendarText = (user, { includeHabits = true, includeTasks = true, singleHabitId = 0 } = {}) => {
  const events = []

  if (includeHabits) {
    const habits = singleHabitId
      ? [getHabit(user.id, singleHabitId)].filter(Boolean)
      : getHabits(user.id)

    habits.forEach((rawHabit) => {
      const habit = ensureHabitDefaults(rawHabit)
      const rrule = buildHabitRRule(habit)
      const times = habit.reminders.length > 0 ? habit.reminders : ['']
      const desc = `${getHabitSectionLabel(habit.section)}${habit.goalType === 'amount' ? ` · ${habit.goalAmount} ${habit.goalUnit}` : ''} · StudyFlow`

      times.forEach((time, idx) => {
        events.push(buildVEvent({
          uid: `studyflow-habit-${habit.id}-${idx}@studyflow.local`,
          summary: `${habit.icon} ${habit.name}`,
          description: desc,
          dateKey: habit.startDate || todayKey(),
          timeHHMM: time,
          rrule,
          withAlarm: Boolean(time)
        }))
      })
    })
  }

  if (includeTasks) {
    getTasks(user.id)
      .filter((task) => task.status !== 'completed' && task.dueDate)
      .forEach((task) => {
        const subjectName = getSubjectName(user.id, task.subjectId)
        const desc = [subjectName, task.description, 'StudyFlow'].filter(Boolean).join(' — ')
        events.push(buildVEvent({
          uid: `studyflow-task-${task.id}@studyflow.local`,
          summary: task.title,
          description: desc,
          dateKey: task.dueDate,
          timeHHMM: task.dueTime || '',
          rrule: buildTaskRRule(task),
          withAlarm: Boolean(task.dueTime)
        }))
      })
  }

  if (events.length === 0) return { ok: false, count: 0, text: '' }

  const header = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StudyFlow//Study Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:StudyFlow'
  ].join('\r\n')

  return {
    ok: true,
    count: events.length,
    text: `${header}\r\n${events.join('\r\n')}\r\nEND:VCALENDAR\r\n`
  }
}

const downloadIcsFile = (user, options = {}) => {
  const result = buildIcsCalendarText(user, options)
  if (!result.ok) return result
  const blob = new Blob([result.text], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const suffix = options.singleHabitId ? `habit-${options.singleHabitId}` : (options.includeTasks ? 'all' : 'habits')
  link.href = url
  link.download = `studyflow-${suffix}-${todayKey()}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return result
}
