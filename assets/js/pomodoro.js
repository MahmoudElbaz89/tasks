// Pomodoro Focus Timer, Stopwatch & Procedural Web Audio White-Noise Engine

const POMO_RING_CIRCUMFERENCE = 565.48

const pomoState = {
  mode: 'focus', // 'focus' | 'short' | 'long' | 'stopwatch'
  running: false,
  remainingSec: 25 * 60,
  elapsedSec: 0,
  selectedTaskId: null,
  sound: 'off' // 'off' | 'brown' | 'rain'
}

let pomoIntervalId = null
let pomoCompleteCallback = null

const getModeDurationSeconds = (mode) => {
  const settings = getPomoSettings()
  if (mode === 'short') return settings.shortBreakMin * 60
  if (mode === 'long') return settings.longBreakMin * 60
  return settings.focusMin * 60
}

const syncPomoToSettings = () => {
  if (pomoState.running || pomoState.mode === 'stopwatch') return
  pomoState.remainingSec = getModeDurationSeconds(pomoState.mode)
  pomoState.elapsedSec = 0
}

syncPomoToSettings()

/* ---------- Web Audio API Ambient Noise & Chime ---------- */

let audioCtx = null
let activeNoiseNodes = null

const getAudioContext = () => {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (Ctx) audioCtx = new Ctx()
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume()
  return audioCtx
}

const stopAmbientNoise = () => {
  if (!activeNoiseNodes) return
  try {
    activeNoiseNodes.source.stop()
    activeNoiseNodes.source.disconnect()
    activeNoiseNodes.gain.disconnect()
  } catch (_) {}
  activeNoiseNodes = null
}

const startAmbientNoise = (type) => {
  stopAmbientNoise()
  if (type === 'off') return
  const ctx = getAudioContext()
  if (!ctx) return

  const sampleRate = ctx.sampleRate
  const bufferLength = sampleRate * 3
  const buffer = ctx.createBuffer(1, bufferLength, sampleRate)
  const output = buffer.getChannelData(0)

  if (type === 'brown') {
    let lastOut = 0
    for (let i = 0; i < bufferLength; i += 1) {
      const white = Math.random() * 2 - 1
      output[i] = (lastOut + 0.02 * white) / 1.02
      lastOut = output[i]
      output[i] *= 2.4
    }
  } else {
    // Gentle rain texture (filtered pink-ish noise)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    for (let i = 0; i < bufferLength; i += 1) {
      const white = Math.random() * 2 - 1
      b0 = 0.99765 * b0 + white * 0.099046
      b1 = 0.963 * b1 + white * 0.2965164
      b2 = 0.57 * b2 + white * 1.0526913
      output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08
    }
  }

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true

  const filter = ctx.createBiquadFilter()
  filter.type = type === 'brown' ? 'lowpass' : 'bandpass'
  filter.frequency.value = type === 'brown' ? 420 : 1100

  const gain = ctx.createGain()
  gain.gain.value = type === 'brown' ? 0.14 : 0.16

  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(0)
  activeNoiseNodes = { source, gain }
}

const setAmbientSound = (soundType) => {
  pomoState.sound = ['off', 'brown', 'rain'].includes(soundType) ? soundType : 'off'
  if (pomoState.running && pomoState.sound !== 'off') startAmbientNoise(pomoState.sound)
  else stopAmbientNoise()
}

const playCompletionChime = () => {
  const ctx = getAudioContext()
  if (!ctx) return
  ;[523.25, 659.25, 783.99].forEach((freq, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const startAt = ctx.currentTime + idx * 0.14
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, startAt)
    gain.gain.setValueAtTime(0.001, startAt)
    gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.45)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(startAt)
    osc.stop(startAt + 0.48)
  })
}

/* ---------- Live DOM Updates (Zero full-page re-render while ticking) ---------- */

const getPomoDisplayClock = () => pomoState.mode === 'stopwatch'
  ? formatClockSeconds(pomoState.elapsedSec)
  : formatClockSeconds(pomoState.remainingSec)

const getPomoProgressFraction = () => {
  if (pomoState.mode === 'stopwatch') {
    return (pomoState.elapsedSec % 1500) / 1500
  }
  const total = getModeDurationSeconds(pomoState.mode)
  if (!total) return 0
  return Math.max(0, Math.min(1, (total - pomoState.remainingSec) / total))
}

const updatePomoDomElements = () => {
  const clockText = getPomoDisplayClock()
  const clockEl = document.querySelector('[data-pomo-clock]')
  if (clockEl) clockEl.textContent = clockText

  const ringEl = document.querySelector('[data-pomo-ring]')
  if (ringEl) {
    const offset = POMO_RING_CIRCUMFERENCE - (POMO_RING_CIRCUMFERENCE * getPomoProgressFraction())
    ringEl.setAttribute('stroke-dashoffset', String(offset))
  }

  const badgeEl = document.querySelector('[data-pomo-nav-badge]')
  if (badgeEl) {
    badgeEl.textContent = pomoState.running ? clockText : ''
    badgeEl.hidden = !pomoState.running
  }
}

/* ---------- Timer Controls ---------- */

const onPomoComplete = (callback) => {
  pomoCompleteCallback = callback
}

const pausePomodoro = () => {
  pomoState.running = false
  if (pomoIntervalId) {
    clearInterval(pomoIntervalId)
    pomoIntervalId = null
  }
  stopAmbientNoise()
  updatePomoDomElements()
}

const finishPomodoroSession = (wasNaturalFinish = false) => {
  const prevMode = pomoState.mode
  const loggedMinutes = prevMode === 'stopwatch'
    ? Math.floor(pomoState.elapsedSec / 60)
    : Math.round(getModeDurationSeconds('focus') / 60)

  pausePomodoro()
  if (wasNaturalFinish) playCompletionChime()

  let savedSession = null
  if ((prevMode === 'focus' || prevMode === 'stopwatch') && loggedMinutes >= 1) {
    savedSession = recordFocusSession(getCurrentUser().id, {
      taskId: pomoState.selectedTaskId,
      durationMinutes: loggedMinutes,
      mode: prevMode === 'stopwatch' ? 'stopwatch' : 'pomo'
    })
  }

  if (prevMode === 'focus' && wasNaturalFinish) {
    pomoState.mode = 'short'
    pomoState.remainingSec = getModeDurationSeconds('short')
  } else if (prevMode !== 'stopwatch') {
    pomoState.remainingSec = getModeDurationSeconds(pomoState.mode)
  }
  pomoState.elapsedSec = 0

  if (pomoCompleteCallback) pomoCompleteCallback({ prevMode, savedSession, wasNaturalFinish })
}

const tickPomodoro = () => {
  if (!pomoState.running) return
  if (pomoState.mode === 'stopwatch') {
    pomoState.elapsedSec += 1
    updatePomoDomElements()
    return
  }
  pomoState.remainingSec = Math.max(0, pomoState.remainingSec - 1)
  updatePomoDomElements()
  if (pomoState.remainingSec === 0) {
    finishPomodoroSession(true)
  }
}

const startPomodoro = () => {
  if (pomoState.running) return
  pomoState.running = true
  if (pomoState.sound !== 'off') startAmbientNoise(pomoState.sound)
  pomoIntervalId = setInterval(tickPomodoro, 1000)
  updatePomoDomElements()
}

const togglePomodoroRunning = () => {
  if (pomoState.running) pausePomodoro()
  else startPomodoro()
}

const resetPomodoro = () => {
  pausePomodoro()
  pomoState.elapsedSec = 0
  if (pomoState.mode !== 'stopwatch') {
    pomoState.remainingSec = getModeDurationSeconds(pomoState.mode)
  }
  updatePomoDomElements()
}

const switchPomodoroMode = (nextMode) => {
  if (!['focus', 'short', 'long', 'stopwatch'].includes(nextMode)) return
  pausePomodoro()
  pomoState.mode = nextMode
  pomoState.elapsedSec = 0
  pomoState.remainingSec = nextMode === 'stopwatch' ? 0 : getModeDurationSeconds(nextMode)
}

const selectPomodoroTask = (taskId) => {
  pomoState.selectedTaskId = Number(taskId) || null
}
