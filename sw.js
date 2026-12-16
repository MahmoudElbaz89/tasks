const CACHE_NAME = 'studyflow-pwa-v7'
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/css/app.css?v=7',
  './assets/js/i18n.js?v=7',
  './assets/js/utils.js?v=7',
  './assets/js/store.js?v=7',
  './assets/js/smart.js?v=7',
  './assets/js/pomodoro.js?v=7',
  './assets/js/sync.js?v=7',
  './assets/js/calendar-export.js?v=7',
  './assets/js/views.js?v=7',
  './assets/js/app.js?v=7'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.hostname.includes('firebaseio.com') || url.hostname.includes('gstatic.com')) return

  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200 && url.origin === self.location.origin) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
        }
        return response
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  )ت
})
// {"version":2,"app":"studyflow","exportedAt":"2026-12-16T08:46:35.257Z","data":{"profile":{"id":1,"name":"محمود الباز","email":"Saved on this device"},"subjects":[{"id":10,"userId":1,"name":"اوراكل","description":"","color":"#6259d9","createdAt":"2026-12-15T19:22:30.788Z","updatedAt":"2026-12-15T19:22:30.788Z"}],"tasks":[{"id":13,"userId":1,"subjectId":null,"title":"كل يوم","description":"","dueDate":"2026-12-16","dueTime":null,"priority":"medium","status":"pending","pinned":false,"tags":[],"repeat":"none","subtasks":[],"focusMinutes":0,"remindedAt":null,"completedAt":null,"createdAt":"2026-12-16T08:40:56.732Z","updatedAt":"2026-12-16T08:41:14.367Z"},{"id":14,"userId":1,"subjectId":null,"title":"تاسكات","description":"","dueDate":null,"dueTime":null,"priority":"medium","status":"pending","pinned":false,"tags":[],"repeat":"none","subtasks":[],"focusMinutes":0,"remindedAt":null,"completedAt":null,"createdAt":"2026-12-16T08:46:35.075Z","updatedAt":"2026-12-16T08:46:35.075Z"}],"habits":[{"id":8,"userId":1,"name":"مينوكسيديل","icon":"🏥","color":"#6259d9","targetPerWeek":3,"checkins":["2026-12-14","2026-12-15"],"createdAt":"2026-12-15T18:44:33.110Z","updatedAt":"2026-12-15T20:53:09.777Z","frequencyType":"daily","daysOfWeek":[0,1,2,3,4,5,6],"intervalDays":2,"goalType":"all","goalAmount":1,"goalUnit":"","startDate":"2026-12-15","goalDays":"forever","section":"others","reminders":["22:00"],"autoLogPopup":true,"logs":{},"durationMinutes":0},{"id":9,"userId":1,"name":"قراءة","icon":"📚","color":"#0000ff","targetPerWeek":7,"checkins":[],"createdAt":"2026-12-15T19:14:11.018Z","updatedAt":"2026-12-15T19:14:11.018Z","frequencyType":"daily","daysOfWeek":[0,1,2,3,4,5,6],"intervalDays":2,"goalType":"all","goalAmount":1,"goalUnit":"","startDate":"2026-12-15","goalDays":"forever","section":"others","reminders":[],"autoLogPopup":false,"logs":{},"durationMinutes":0},{"name":"ديرما","icon":"📚","color":"#6259d9","frequencyType":"daily","daysOfWeek":[0,2,5],"targetPerWeek":7,"intervalDays":2,"goalType":"all","goalAmount":20,"goalUnit":"","startDate":"2026-12-15","goalDays":"forever","section":"night","reminders":["22:00"],"autoLogPopup":true,"logs":{},"checkins":["2026-12-14"],"id":11,"userId":1,"createdAt":"2026-12-15T20:50:13.530Z","updatedAt":"2026-12-15T20:53:31.500Z","durationMinutes":0},{"name":"مذاكرة","icon":"📚","color":"#6259d9","frequencyType":"daily","daysOfWeek":[0,1,2,3,4,5,6],"targetPerWeek":7,"intervalDays":2,"goalType":"amount","goalAmount":20,"goalUnit":"","startDate":"2026-12-16","goalDays":"forever","section":"morning","reminders":[],"autoLogPopup":false,"logs":{},"checkins":["2026-12-16"],"id":12,"userId":1,"createdAt":"2026-12-16T07:40:21.781Z","updatedAt":"2026-12-16T07:42:08.352Z","durationMinutes":0}],"focusSessions":[],"pomoSettings":{"focusMin":25,"shortBreakMin":5,"longBreakMin":15,"dailyGoalMin":120},"customHabitSections":[],"dailyWakeLogs":{"2026-12-15":{"wakeTime":"21:46","wokenAt":"2026-12-15T19:46:45.069Z"},"2026-12-16":{"wakeTime":"08:15","wokenAt":"2026-12-16T07:43:33.760Z"}},"nextId":15,"updatedAt":"2026-12-16T08:46:35.075Z"}}