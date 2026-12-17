// Pomodoro Focus Timer, Stopwatch & Multi-Soundscape Web Audio Calm Music Engine

const POMO_RING_CIRCUMFERENCE = 565.48
const VALID_SOUNDS = ['off', 'brown', 'rain', 'piano', 'lofi', 'binaural', 'fireplace']

const pomoState = {
  mode: 'focus', // 'focus' | 'short' | 'long' | 'stopwatch'
  running: false,
  remainingSec: 25 * 60,
  elapsedSec: 0,
  selectedTaskId: null,
  sound: 'off',
  volume: 0.5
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

/* ---------- Web Audio API Calm Music & Ambient Noise Engine ---------- */

let audioCtx = null
let activeAudioCleanup = null
let activeMasterGain = null

const getAudioContext = () => {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (Ctx) audioCtx = new Ctx()
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume()
  return audioCtx
}

const stopAmbientNoise = () => {
  if (activeAudioCleanup) {
    try { activeAudioCleanup() } catch (_) {}
    activeAudioCleanup = null
  }
  activeMasterGain = null
}

const createNoiseBuffer = (ctx, type) => {
  const sampleRate = ctx.sampleRate
  const length = sampleRate * 4
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const out = buffer.getChannelData(0)

  if (type === 'brown' || type === 'fireplace') {
    let last = 0
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1
      out[i] = (last + 0.02 * white) / 1.02
      last = out[i]
      out[i] *= type === 'fireplace' ? 2.8 : 2.4
      if (type === 'fireplace' && Math.random() < 0.00055) {
        out[i] += (Math.random() * 2 - 1) * 0.45
      }
    }
    return buffer
  }

  let b0 = 0
  let b1 = 0
  let b2 = 0
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1
    b0 = 0.99765 * b0 + white * 0.099046
    b1 = 0.963 * b1 + white * 0.2965164
    b2 = 0.57 * b2 + white * 1.0526913
    out[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08
  }
  return buffer
}

const startSoftPianoLoop = (ctx, masterGain) => {
  // Calm warm pentatonic progressions (Cmaj9 -> Am9 -> Fmaj9 -> G6)
  const chords = [
    [261.63, 329.63, 392.00, 493.88, 587.33],
    [220.00, 261.63, 329.63, 392.00, 493.88],
    [174.61, 220.00, 261.63, 329.63, 392.00],
    [196.00, 246.94, 293.66, 329.63, 440.00]
  ]
  let chordIdx = 0
  let noteIdx = 0

  const playNote = () => {
    const now = ctx.currentTime
    const chord = chords[chordIdx]
    const freq = chord[noteIdx % chord.length]
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const env = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    overtone.type = 'sine'
    overtone.frequency.setValueAtTime(freq * 2, now)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(1150, now)
    filter.frequency.exponentialRampToValueAtTime(360, now + 2.4)

    env.gain.setValueAtTime(0.0001, now)
    env.gain.linearRampToValueAtTime(0.22, now + 0.08)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 3.2)

    const overGain = ctx.createGain()
    overGain.gain.value = 0.18

    osc.connect(filter)
    overtone.connect(overGain)
    overGain.connect(filter)
    filter.connect(env)
    env.connect(masterGain)

    osc.start(now)
    overtone.start(now)
    osc.stop(now + 3.3)
    overtone.stop(now + 3.3)

    noteIdx += 1
    if (noteIdx >= chord.length) {
      noteIdx = 0
      chordIdx = (chordIdx + 1) % chords.length
    }
  }

  playNote()
  const timer = setInterval(playNote, 1350)
  return () => clearInterval(timer)
}

const startLofiPadLoop = (ctx, masterGain) => {
  const progressions = [
    [130.81, 164.81, 196.00, 246.94],
    [110.00, 130.81, 164.81, 196.00],
    [146.83, 174.61, 220.00, 261.63],
    [123.47, 146.83, 196.00, 246.94]
  ]
  let idx = 0

  // Subtle cozy rain bed behind the warm pad
  const noiseSrc = ctx.createBufferSource()
  noiseSrc.buffer = createNoiseBuffer(ctx, 'rain')
  noiseSrc.loop = true
  const noiseFilter = ctx.createBiquadFilter()
  noiseFilter.type = 'lowpass'
  noiseFilter.frequency.value = 650
  const noiseGain = ctx.createGain()
  noiseGain.gain.value = 0.09
  noiseSrc.connect(noiseFilter)
  noiseFilter.connect(noiseGain)
  noiseGain.connect(masterGain)
  noiseSrc.start(0)

  const playChord = () => {
    const now = ctx.currentTime
    const freqs = progressions[idx]
    idx = (idx + 1) % progressions.length
    freqs.forEach((f) => {
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const env = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(f, now)
      filter.type = 'lowpass'
      filter.frequency.value = 720
      env.gain.setValueAtTime(0.0001, now)
      env.gain.linearRampToValueAtTime(0.085, now + 1.4)
      env.gain.linearRampToValueAtTime(0.065, now + 3.8)
      env.gain.exponentialRampToValueAtTime(0.0001, now + 5.6)
      osc.connect(filter)
      filter.connect(env)
      env.connect(masterGain)
      osc.start(now)
      osc.stop(now + 5.8)
    })
  }

  playChord()
  const timer = setInterval(playChord, 4800)
  return () => {
    clearInterval(timer)
    try { noiseSrc.stop() } catch (_) {}
  }
}

const startBinauralAlpha = (ctx, masterGain) => {
  // 10 Hz Alpha focus beat (200 Hz Left / 210 Hz Right)
  const merger = ctx.createChannelMerger(2)
  const leftOsc = ctx.createOscillator()
  const rightOsc = ctx.createOscillator()
  const leftGain = ctx.createGain()
  const rightGain = ctx.createGain()

  leftOsc.type = 'sine'
  rightOsc.type = 'sine'
  leftOsc.frequency.value = 200
  rightOsc.frequency.value = 210
  leftGain.gain.value = 0.14
  rightGain.gain.value = 0.14

  leftOsc.connect(leftGain)
  rightOsc.connect(rightGain)
  leftGain.connect(merger, 0, 0)
  rightGain.connect(merger, 0, 1)
  merger.connect(masterGain)

  leftOsc.start(0)
  rightOsc.start(0)
  return () => {
    try {
      leftOsc.stop()
      rightOsc.stop()
    } catch (_) {}
  }
}

const startAmbientNoise = (type) => {
  stopAmbientNoise()
  if (type === 'off') return
  const ctx = getAudioContext()
  if (!ctx) return

  const masterGain = ctx.createGain()
  masterGain.gain.value = Math.max(0.02, Math.min(1, Number(pomoState.volume) || 0.5))
  masterGain.connect(ctx.destination)
  activeMasterGain = masterGain

  if (type === 'piano') {
    const stopLoop = startSoftPianoLoop(ctx, masterGain)
    activeAudioCleanup = () => { stopLoop(); masterGain.disconnect() }
    return
  }

  if (type === 'lofi') {
    const stopLoop = startLofiPadLoop(ctx, masterGain)
    activeAudioCleanup = () => { stopLoop(); masterGain.disconnect() }
    return
  }

  if (type === 'binaural') {
    const stopLoop = startBinauralAlpha(ctx, masterGain)
    activeAudioCleanup = () => { stopLoop(); masterGain.disconnect() }
    return
  }

  const source = ctx.createBufferSource()
  source.buffer = createNoiseBuffer(ctx, type)
  source.loop = true

  const filter = ctx.createBiquadFilter()
  if (type === 'brown') {
    filter.type = 'lowpass'
    filter.frequency.value = 420
  } else if (type === 'fireplace') {
    filter.type = 'lowpass'
    filter.frequency.value = 540
  } else {
    filter.type = 'bandpass'
    filter.frequency.value = 1100
  }

  const baseGain = ctx.createGain()
  baseGain.gain.value = type === 'rain' ? 0.34 : 0.28

  source.connect(filter)
  filter.connect(baseGain)
  baseGain.connect(masterGain)
  source.start(0)

  activeAudioCleanup = () => {
    try { source.stop() } catch (_) {}
    source.disconnect()
    masterGain.disconnect()
  }
}

const setAmbientSound = (soundType) => {
  pomoState.sound = VALID_SOUNDS.includes(soundType) ? soundType : 'off'
  if (pomoState.sound !== 'off') startAmbientNoise(pomoState.sound)
  else stopAmbientNoise()
}

const setAmbientVolume = (vol) => {
  const clamped = Math.max(0.05, Math.min(1, Number(vol) || 0.5))
  pomoState.volume = clamped
  if (activeMasterGain) activeMasterGain.gain.value = clamped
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

/* ---------- Live DOM Updates ---------- */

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
  if (pomoState.sound !== 'off' && !activeAudioCleanup) startAmbientNoise(pomoState.sound)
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
