// Avisos sonoros del entrenamiento (fin de descanso, cronómetro, ejercicio
// completado) — se generan con Web Audio en vez de cargar archivos de
// audio, así no se arrastra ningún asset con licencia dudosa.
// El tono y el volumen se configuran por rutina (ver RoutineBuilder); el
// botón de la cabecera de la sesión (soundOn) es el silencio maestro.
import { useStore } from '../store'

export const TONES = {
  chime: { label: 'Campanilla', hint: 'Dos notas suaves' },
  bell: { label: 'Campana', hint: 'Una nota larga' },
  beep: { label: 'Pitido', hint: 'Tres toques cortos' },
  alarm: { label: 'Alarma', hint: 'Fuerte, se oye sobre la música' },
  none: { label: 'Sin sonido', hint: 'Solo vibración' },
}
export const DEFAULT_ALERT = { tone: 'chime', volume: 0.8 }

let ctx = null
function getCtx() {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

// iOS/Safari solo deja sonar el audio si el contexto se "desbloquea" dentro
// de un toque del usuario. Los avisos de descanso suenan desde un temporizador
// (sin toque), así que se desbloquea una vez en el primer toque de la app.
let unlocked = false
function unlock() {
  if (unlocked) return
  try {
    const c = getCtx()
    const b = c.createBuffer(1, 1, 22050)
    const src = c.createBufferSource()
    src.buffer = b
    src.connect(c.destination)
    src.start(0)
    unlocked = true
  } catch { /* sin audio */ }
}
if (typeof window !== 'undefined') {
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { passive: true }))
}

// Atenuar la música/otros sonidos del dispositivo mientras suena el aviso:
// la API de sesión de audio (Safari/iOS 16.4+) con tipo "transient" hace que
// el sistema baje el volumen de lo demás durante el aviso y lo restaure al
// terminar. En navegadores sin esa API el aviso simplemente se mezcla.
let duckTimer = null
function duck(ms) {
  try {
    const as = navigator.audioSession
    if (!as) return
    as.type = 'transient'
    clearTimeout(duckTimer)
    duckTimer = setTimeout(() => { try { as.type = 'auto' } catch { /* noop */ } }, ms + 400)
  } catch { /* noop */ }
}
function buzz(pattern) {
  try { navigator.vibrate?.(pattern) } catch { /* sin vibración */ }
}

// Curva de volumen: 100% = ganancia 0.9 (se oye sobre música), con curva
// cuadrática para que el control tenga recorrido útil en los niveles bajos.
function note({ freq, duration, delay = 0, type = 'sine', volume = 1, attack = 0.01 }) {
  try {
    const c = getCtx()
    const startAt = c.currentTime + delay
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.value = freq
    const vv = Math.max(0, Math.min(1, volume))
    const peak = Math.max(0.0005, 0.9 * vv * vv)
    gain.gain.setValueAtTime(0.0001, startAt)
    gain.gain.exponentialRampToValueAtTime(peak, startAt + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
    osc.connect(gain).connect(c.destination)
    osc.start(startAt)
    osc.stop(startAt + duration + 0.02)
  } catch { /* Web Audio no disponible o bloqueado — sin sonido, sin romper el flujo */ }
}

const TONE_MS = { chime: 300, bell: 900, beep: 500, alarm: 1300, none: 0 }

function play(toneId, volume) {
  if (toneId !== 'none') duck(TONE_MS[toneId] || 800)
  buzz(toneId === 'alarm' ? [250, 100, 250, 100, 250] : [180, 80, 180])
  switch (toneId) {
    case 'alarm':
      for (let i = 0; i < 4; i++) note({ freq: i % 2 ? 1500 : 1200, duration: 0.18, volume, type: 'square', delay: i * 0.28, attack: 0.004 })
      break
    case 'bell':
      note({ freq: 660, duration: 0.9, volume, attack: 0.005 })
      note({ freq: 1320, duration: 0.5, volume: volume * 0.35, attack: 0.005 })
      break
    case 'beep':
      note({ freq: 1000, duration: 0.09, volume, type: 'triangle' })
      note({ freq: 1000, duration: 0.09, volume, type: 'triangle', delay: 0.16 })
      note({ freq: 1000, duration: 0.12, volume, type: 'triangle', delay: 0.32 })
      break
    case 'none':
      break
    case 'chime':
    default:
      note({ freq: 880, duration: 0.1, volume })
      note({ freq: 1046, duration: 0.14, volume, delay: 0.13 })
  }
}

// Fin de descanso / cronómetro cumplido — respeta el silencio maestro.
export function playAlert(alert = DEFAULT_ALERT) {
  if (!useStore.getState().soundOn) return
  play(alert?.tone || DEFAULT_ALERT.tone, alert?.volume ?? DEFAULT_ALERT.volume)
}

// Compatibilidad: llamadas viejas sin configuración de rutina.
export function playChime() { playAlert(DEFAULT_ALERT) }

// Ejercicio completado (todas las series) — tres notas ascendentes, más
// corto y "de premio" que el de descanso para que se distinga.
export function playComplete(alert = DEFAULT_ALERT) {
  if (!useStore.getState().soundOn || alert?.tone === 'none') return
  const v = alert?.volume ?? DEFAULT_ALERT.volume
  note({ freq: 784, duration: 0.09, volume: v })
  note({ freq: 988, duration: 0.09, volume: v, delay: 0.1 })
  note({ freq: 1318, duration: 0.18, volume: v, delay: 0.2 })
}

// Vista previa desde el editor de rutina — se oye aunque el silencio
// maestro esté activo (el usuario está tocando "escuchar" a propósito).
export function previewTone(toneId, volume = DEFAULT_ALERT.volume) {
  play(toneId, volume)
}
