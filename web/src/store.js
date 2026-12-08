import { create } from 'zustand'

// ─────────────────────────────────────────────────────────
// Estado global — MISMA forma que la app legacy (clave zs2)
// para que los datos existentes del usuario se conserven.
// ─────────────────────────────────────────────────────────

const DEFAULTS = {
  onboarded: false,
  profile: { name: '', sex: 'male', age: 25, height: 170, weight: 70, goal: 'lose', activity: 'moderate' },
  nutrition: { kcal: 2000, prot: 150, carb: 200, fat: 65 },
  today: { kcal: 0, prot: 0, carb: 0, fat: 0, water: 0 },
  meals: { breakfast: [], lunch: [], dinner: [], snack: [] },
  log: [],
  weightLog: [],
  streak: 1,
  fastingActive: false,
  fastingStart: null,
  // Fitness
  unit: 'kg',
  routines: [],
  workoutLogs: [],
  activeWorkout: null,
  anthro: [],
  mealPlan: null,
  // Nuevos (rediseño React)
  theme: 'light',     // 'light' | 'dark' — claro es el predeterminado
  defaultAlert: null, // tono/volumen del aviso de descanso por defecto (null = predeterminado)
  soundOn: true,      // pitido de fin de descanso/cronómetro en el entrenamiento
  waterGoal: 8,       // porciones por día, configurable
  waterGlassMl: 250,  // ml por porción de agua (250, 500, 750, 1000)
  fastingHours: 16,   // protocolo de ayuno: 16 (16:8), 18 (18:6) o 20 (20:4)
  foodFreq: {},       // alimentos más usados: nombre → { count, item } (para Rápidos)
  recipes: [],        // recetas guardadas por el usuario
  customFoods: [],    // alimentos creados por el usuario (por 100g/100ml)
  mealSplit: { breakfast: 25, lunch: 35, dinner: 25, snack: 15 }, // % de kcal por comida
  badgeUnlocks: {},   // logro → timestamp de desbloqueo (para destacarlo)
  aiTip: null,        // recomendación del día cacheada { date, text, source }
  progressPhoto: null, // legado — migrada a progressPhotos al iniciar
  progressPhotos: [], // galería de progreso [{ ts, data (jpeg base64 pequeño) }] máx 8
}

function loadLocal() {
  try {
    const raw = localStorage.getItem('zs2')
    if (!raw) return {}
    const d = JSON.parse(raw)
    return typeof d === 'object' && d ? d : {}
  } catch { return {} }
}

export const useStore = create((set, get) => ({
  ...DEFAULTS,
  ...loadLocal(),
  user: null,          // usuario Firebase (no se persiste)
  syncedAt: null,      // último guardado en la nube
  toasts: [],

  // Mutador central: aplica cambios, persiste local y dispara sync a la nube
  patch(partial) {
    set(partial)
    persist(get())
  },

  setUser(user) { set({ user }) },

  toast(msg, type = '') {
    const id = Date.now() + Math.random()
    set(s => ({ toasts: [...s.toasts, { id, msg, type }] }))
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), 2600)
  },
}))

let saveTimer = null
function persist(state) {
  localStorage.setItem('zs2', JSON.stringify(serializable(state)))
  // Debounce del guardado en la nube para no saturar Firestore
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    import('./lib/firebase').then(m => m.cloudSave()).catch(() => {})
  }, 800)
}

export function serializable(s) {
  const { user, syncedAt, toasts, patch, setUser, toast, ...data } = s
  return data
}

// Solo las claves conocidas del estado, con el tipo esperado — un respaldo
// JSON (o cualquier objeto externo) no puede meter claves arbitrarias,
// __proto__, ni reemplazar un arreglo por un string.
const DANGEROUS = new Set(['__proto__', 'constructor', 'prototype'])
export function sanitizeBackup(data) {
  const out = {}
  for (const k of Object.keys(DEFAULTS)) {
    if (DANGEROUS.has(k) || !(k in data)) continue
    const v = data[k], d = DEFAULTS[k]
    if (Array.isArray(d)) { if (Array.isArray(v)) out[k] = v.slice(0, 500) }
    else if (d !== null && typeof d === 'object') { if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = v }
    else if (d === null) out[k] = v
    else if (typeof v === typeof d) out[k] = v
  }
  return out
}

// Borra todo rastro local (estado + claves sueltas) y vuelve al estado
// inicial — al cerrar sesión o al entrar con OTRA cuenta en el mismo
// dispositivo, para que los datos de una cuenta nunca se mezclen con la otra.
export function resetLocal() {
  try {
    ;['zs2', 'zs_groq_key', 'zs_day', 'zs_uid'].forEach(k => localStorage.removeItem(k))
  } catch { /* sin localStorage */ }
  useStore.setState({ ...DEFAULTS, user: null, syncedAt: null, toasts: [] })
}

// Migración: la foto única de progreso pasa a la galería
{
  const st0 = useStore.getState()
  if (st0.progressPhoto?.data && !(st0.progressPhotos || []).length) {
    useStore.getState().patch({ progressPhotos: [st0.progressPhoto], progressPhoto: null })
  }
}

// ── Cambio de día: archivar ayer y resetear hoy ──────────
export function rolloverIfNewDay() {
  const s = useStore.getState()
  const todayStr = new Date().toDateString()
  const lastDay = localStorage.getItem('zs_day')
  if (lastDay === todayStr) return
  if (lastDay && (s.today.kcal || 0) > 0) {
    const yaArchivado = (s.log || []).some(l => l.date === lastDay)
    if (!yaArchivado) {
      const log = [...(s.log || []), { date: lastDay, ...s.today }].slice(-60)
      let streak = s.streak || 1
      try {
        const diff = Math.round((new Date(todayStr) - new Date(lastDay)) / 86400000)
        streak = diff === 1 ? streak + 1 : 1
      } catch { /* fecha ilegible */ }
      s.patch({ log, streak })
    }
  }
  localStorage.setItem('zs_day', todayStr)
  s.patch({ today: { kcal: 0, prot: 0, carb: 0, fat: 0, water: 0 }, meals: { breakfast: [], lunch: [], dinner: [], snack: [] } })
}

// ── Unidades de peso (interno SIEMPRE kg) ────────────────
const LB_PER_KG = 2.20462
export const unitLbl = () => (useStore.getState().unit === 'lb' ? 'lb' : 'kg')
export const fromKg = kg => unitLbl() === 'lb' ? Math.round(kg * LB_PER_KG * 10) / 10 : Math.round(kg * 10) / 10
export const toKg = v => unitLbl() === 'lb' ? Math.round(v / LB_PER_KG * 100) / 100 : v
