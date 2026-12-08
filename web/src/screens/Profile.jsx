import { useEffect, useState } from 'react'
import {
  Moon, Sun, GlassWater, KeyRound, Download, FileSpreadsheet, LogOut, LogIn,
  Pencil, Trash2, Scale, Timer, Upload, Info, Target, Eye, Lock, ExternalLink, Clipboard, Bell, Trophy,
} from 'lucide-react'
import { getBadges } from '../lib/badges'
import { ChevronDown } from 'lucide-react'
import { useStore, serializable, sanitizeBackup } from '../store'
import { signIn, logOut } from '../lib/firebase'
import { pushSupported, subscribeToPush, unsubscribeFromPush, isPushSubscribed } from '../lib/push'
import { getKey, setKey } from '../lib/ai'
import { calcNutrition, GOALS, ACTIVITIES } from '../lib/calc'
import { Sheet, Button, Input, Chip, ask } from '../components/ui'
import { RestAlertEditor } from './RoutineBuilder'
import { DEFAULT_ALERT, TONES } from '../lib/sound'
import { exName } from '../lib/train'

// Foto de perfil de Google — si falla al cargar (bloqueada por un
// ad-blocker/extensión de privacidad, sin red, o URL vencida) cae a la
// inicial del nombre en vez de dejar el ícono de imagen rota.
function UserAvatar({ url, fallback }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <>{fallback}</>
  return <img src={url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />
}

// Sección plegable: solo el título a la vista, se expande al tocar
function Section({ title, right, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="card mt-3 overflow-hidden">
      <div className="flex w-full items-center justify-between px-4 py-3.5">
        {/* Antes todo el header era un solo <button>, y `right` (cuando
            traía un elemento clicable, ej. "Editar") quedaba anidado
            adentro — un botón dentro de otro botón es HTML inválido y
            confunde teclado/lector de pantalla. Ahora son elementos
            hermanos: cada uno con su propia área táctil real. */}
        <button onClick={() => setOpen(o => !o)} className="flex flex-1 items-center gap-2 py-1 text-left" aria-expanded={open}>
          <span className="text-[13px] font-bold">{title}</span>
        </button>
        <span className="flex items-center gap-2">
          {right}
          <button onClick={() => setOpen(o => !o)} className="p-2 text-ink3" aria-label={open ? 'Contraer sección' : 'Expandir sección'} aria-expanded={open}>
            <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </span>
      </div>
      {open && <div className="border-t border-line px-3 pb-3 pt-2 fade-up">{children}</div>}
    </div>
  )
}

export default function Profile() {
  const s = useStore()
  const [editOpen, setEditOpen] = useState(false)
  const [keyOpen, setKeyOpen] = useState(false)
  const [alertOpen, setAlertOpen] = useState(false)
  const [selectedBadge, setSelectedBadge] = useState(null)
  const name = s.profile.name || s.user?.displayName?.split(' ')[0] || 'Zestly'

  const badges = getBadges(s)

  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-4">
      {/* Hero con arco de logros sobre el avatar */}
      <div className="flex flex-col items-center text-center">
        <BadgeArc badges={badges} unlocks={s.badgeUnlocks || {}} onTap={setSelectedBadge}>
          <div className="flex items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-500 to-accent-600 font-display text-2xl font-bold text-white" style={{ width: 72, height: 72 }}>
            <UserAvatar url={s.user?.photoURL} fallback={name[0].toUpperCase()} />
          </div>
        </BadgeArc>
        <h1 className="font-display mt-1 text-xl font-bold">{name}</h1>
        <p className="text-xs text-ink2">{GOALS[s.profile.goal]} · {s.nutrition.kcal} kcal/día</p>
        <p className="mt-1 text-[10px] font-semibold text-amber-500">Logros {badges.filter(b => b.on).length}/{badges.length}</p>
      </div>

      {/* Cuenta */}
      {s.user ? (
        <div className="card mt-4 flex items-center gap-3 p-3.5">
          <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-card2 text-xs font-bold text-ink2">
            <UserAvatar url={s.user.photoURL} fallback={(s.user.displayName || s.user.email || '?')[0].toUpperCase()} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold">{s.user.displayName}</div>
            <div className="truncate text-[11px] text-ink3">{s.user.email}</div>
          </div>
          <span className="text-[10px] font-semibold text-emerald-600">Sincronizado</span>
        </div>
      ) : (
        <Button variant="ghost" className="mt-4 flex items-center justify-center gap-2"
          onClick={() => signIn().catch(e => s.toast('Error al iniciar sesión: ' + (e.message || '').slice(0, 80), 'err'))}>
          <LogIn size={15} /> Vincular Google — activa la sincronización
        </Button>
      )}

      {/* Preferencias */}
      <Section title="Preferencias" defaultOpen>
      <div className="divide-y divide-[var(--border)]">
        <Row icon={s.theme === 'dark' ? Moon : Sun} label="Modo oscuro">
          <button
            onClick={() => s.patch({ theme: s.theme === 'dark' ? 'light' : 'dark' })}
            className={`relative h-6 w-11 rounded-full transition-colors ${s.theme === 'dark' ? 'bg-brand-600' : 'bg-line'}`}
            aria-label="Cambiar tema"
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${s.theme === 'dark' ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </Row>
        <NotificationsRow loggedIn={!!s.user} toast={s.toast} />
        <Row icon={Bell} label="Aviso de descanso" onClick={() => setAlertOpen(true)}>
          <span className="text-xs font-semibold text-ink2">{s.soundOn ? `${TONES[(s.defaultAlert || DEFAULT_ALERT).tone]?.label} · ${Math.round((s.defaultAlert || DEFAULT_ALERT).volume * 100)}%` : 'Silenciado'}</span>
        </Row>
        <Row icon={GlassWater} label={`Meta de agua: ${s.waterGoal || 8} porciones`}>
          <div className="flex items-center gap-2">
            <button className="h-7 w-7 rounded-full border border-line text-ink2" onClick={() => s.patch({ waterGoal: Math.max(1, (s.waterGoal || 8) - 1) })}>−</button>
            <button className="h-7 w-7 rounded-full bg-brand-600 text-white" onClick={() => s.patch({ waterGoal: Math.min(20, (s.waterGoal || 8) + 1) })}>+</button>
          </div>
        </Row>
        <Row icon={GlassWater} label={`Porción de agua: ${(s.waterGlassMl || 250) >= 1000 ? `${(s.waterGlassMl || 250) / 1000}L` : `${s.waterGlassMl || 250}ml`}`}>
          <div className="flex gap-1.5">
            {[250, 500, 750, 1000].map(ml => (
              <button key={ml} onClick={() => {
                const oldMl = s.waterGlassMl || 250
                const totalMl = (s.waterGoal || 8) * oldMl
                s.patch({ waterGlassMl: ml, waterGoal: Math.max(1, Math.round(totalMl / ml)) })
              }}
                className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                  (s.waterGlassMl || 250) === ml ? 'border-brand-500 bg-brand-500/10 text-brand-600' : 'border-line text-ink3'
                }`}>{ml >= 1000 ? `${ml / 1000}L` : `${ml}ml`}</button>
            ))}
          </div>
        </Row>
        <Row icon={Scale} label="Unidad de peso">
          <div className="flex overflow-hidden rounded-lg border border-line text-[11px] font-bold">
            <button onClick={() => s.patch({ unit: 'kg' })} className={`px-2.5 py-1.5 ${s.unit !== 'lb' ? 'bg-brand-600 text-white' : 'text-ink3'}`}>KG</button>
            <button onClick={() => s.patch({ unit: 'lb' })} className={`px-2.5 py-1.5 ${s.unit === 'lb' ? 'bg-brand-600 text-white' : 'text-ink3'}`}>LB</button>
          </div>
        </Row>
        <Row icon={Timer} label="Protocolo de ayuno">
          <div className="flex gap-1.5">
            {[16, 18, 20].map(h => (
              <button key={h} onClick={() => s.patch({ fastingHours: h })}
                className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                  (s.fastingHours || 16) === h ? 'border-accent-500 bg-accent-500/10 text-accent-600' : 'border-line text-ink3'
                }`}>{h}:{24 - h}</button>
            ))}
          </div>
        </Row>
        <Row icon={KeyRound} label="Clave IA" onClick={() => setKeyOpen(true)}>
          <span className={`text-xs font-semibold ${getKey() ? 'text-emerald-600' : 'text-orange-500'}`}>
            {getKey() ? 'Activa' : 'Sin configurar'}
          </span>
        </Row>
        <MealSplitEditor />
      </div>
      </Section>

      {/* Mis datos */}
      <Section title="Mis datos" right={
        <button onClick={() => setEditOpen(true)} className="flex items-center gap-1 px-1.5 py-1 text-xs font-semibold text-brand-600">
          <Pencil size={12} /> Editar
        </button>
      }>
      <div className="divide-y divide-[var(--border)]">
        {[['Edad', `${s.profile.age} años`], ['Altura', `${s.profile.height} cm`], ['Peso', `${s.profile.weight} kg`],
          ['Actividad', ACTIVITIES[s.profile.activity]],
          ['Metas', `${s.nutrition.kcal} kcal · P${s.nutrition.prot} C${s.nutrition.carb} G${s.nutrition.fat}`]].map(([l, v]) => (
          <div key={l} className="flex items-center justify-between px-4 py-3 text-[13px]">
            <span className="text-ink2">{l}</span><span className="font-semibold">{v}</span>
          </div>
        ))}
      </div>
      </Section>

      {/* Datos y cuenta */}
      <Section title="Datos y respaldos">
      <div className="divide-y divide-[var(--border)]">
        <Row icon={Download} label="Exportar datos (JSON)" onClick={() => exportJSON(s)} />
        <Row icon={FileSpreadsheet} label="Exportar entrenos (CSV)" onClick={() => exportCSV(s)} />
        <Row icon={FileSpreadsheet} label="Exportar nutrición (CSV)" onClick={() => exportNutritionCSV(s)} />
        <ImportRow />
        <Row icon={Info} label="Versión">
          <span className="text-xs text-ink3">Zestly 2.0 · React</span>
        </Row>
        {s.user && <Row icon={LogOut} label="Cerrar sesión" onClick={() => logOut().then(() => s.toast('Sesión cerrada'))} />}
      </div>
      </Section>

      {/* Sobre Zestly */}
      <Section title="Sobre Zestly">
        <div className="flex flex-col gap-2.5 pt-1">
          <div className="card border-brand-200 bg-brand-50/50 p-3.5 dark:border-brand-800 dark:bg-brand-900/20">
            <div className="mb-1 flex items-center gap-2 text-[12px] font-bold text-brand-700 dark:text-brand-300">
              <Target size={14} /> Misión
            </div>
            <p className="text-[12px] leading-relaxed text-ink2">
              Hacer que la disciplina sea fácil: registrar lo que comes, entrenar con propósito y ver tu
              progreso sin fricción, con inteligencia artificial que te acompaña en cada decisión.
            </p>
          </div>
          <div className="card border-accent-400/30 bg-accent-500/5 p-3.5">
            <div className="mb-1 flex items-center gap-2 text-[12px] font-bold text-accent-600">
              <Eye size={14} /> Visión
            </div>
            <p className="text-[12px] leading-relaxed text-ink2">
              Ser el compañero integral de tu estilo de vida fitness: nutrición, entrenamiento y hábitos
              en una sola app que crece contigo — de la primera rutina al mejor físico de tu vida.
            </p>
          </div>
          {/* TODO: agregar aquí más datos del creador (bio, contacto, redes) */}
          <p className="px-1 text-center text-[10px] italic text-ink3">
            Próximamente: más sobre el creador de Zestly.
          </p>
        </div>
      </Section>

      <button
        onClick={async () => { if (await ask('¿Seguro? Se borrarán todos tus datos locales.', { danger: true, confirmLabel: 'Borrar' })) { localStorage.clear(); location.reload() } }}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 py-3 text-sm font-semibold text-rose-500 dark:border-rose-900"
      >
        <Trash2 size={15} /> Reiniciar todos los datos
      </button>
      <div className="h-6" />

      <EditProfileSheet open={editOpen} onClose={() => setEditOpen(false)} />
      <KeySheet open={keyOpen} onClose={() => setKeyOpen(false)} />
      <Sheet open={alertOpen} onClose={() => setAlertOpen(false)} title="Aviso de descanso" subtitle="Tono y volumen por defecto (una rutina puede tener el suyo)">
        <RestAlertEditor alert={s.defaultAlert || DEFAULT_ALERT} onChange={a => s.patch({ defaultAlert: a })} />
        <p className="mt-3 text-[11px] leading-relaxed text-ink2">Si suena música en el teléfono, el aviso intenta bajarla un momento (iPhone con Safari reciente). En otros navegadores se mezcla con la música: usa «Alarma» o sube el volumen. Con la pantalla bloqueada o la app cerrada el navegador no puede reproducir sonido.</p>
      </Sheet>
      <BadgeSheet badge={selectedBadge} unlocks={s.badgeUnlocks || {}} onClose={() => setSelectedBadge(null)} />
    </div>
  )
}

// ── Distribución de calorías por comida ──────────────────
const SPLIT_MEALS = [['breakfast', 'Desayuno'], ['lunch', 'Almuerzo'], ['dinner', 'Cena'], ['snack', 'Snack']]
function MealSplitEditor() {
  const s = useStore()
  const split = { breakfast: 25, lunch: 35, dinner: 25, snack: 15, ...(s.mealSplit || {}) }
  const total = SPLIT_MEALS.reduce((t, [k]) => t + split[k], 0)
  const nudge = (k, d) => {
    const v = Math.max(0, Math.min(70, split[k] + d))
    s.patch({ mealSplit: { ...split, [k]: v } })
  }
  return (
    <div className="px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-medium">Distribución de calorías</span>
        <span className={`text-[11px] font-bold ${total === 100 ? 'text-emerald-600' : 'text-orange-500'}`}>
          {total}%{total !== 100 ? ' — ajusta a 100%' : ''}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {SPLIT_MEALS.map(([k, label]) => (
          <div key={k} className="flex items-center gap-2 text-[12px]">
            <span className="w-20 shrink-0 text-ink2">{label}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${split[k]}%` }} />
            </div>
            <button onClick={() => nudge(k, -5)} className="h-6 w-6 shrink-0 rounded-full border border-line text-ink2">−</button>
            <span className="w-14 shrink-0 text-center font-semibold">{split[k]}% <span className="font-normal text-ink3">· {Math.round(s.nutrition.kcal * split[k] / 100)}</span></span>
            <button onClick={() => nudge(k, 5)} className="h-6 w-6 shrink-0 rounded-full bg-brand-600 text-white">+</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Medalla de logro ──────────────────────────────────────
// Compartida entre el arco del avatar (36px) y el modal de detalle
// (grande) — desbloqueada: bisel de oro/ámbar con relieve metálico
// (sombras internas + un brillo diagonal) sobre el mismo ámbar que ya
// usa la app para logros; bloqueada: el MISMO relieve pero en metal
// apagado/desaturado, con un pequeño candado superpuesto — se reconoce
// que es la misma medalla, solo que sin "encender", para que
// desbloquearla se sienta un premio real y no solo un cambio de color.
function Medal({ icon: Icon, on, size = 36 }) {
  const iconSize = Math.round(size * 0.42)
  const lockSize = Math.max(12, Math.round(size * 0.4))
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size }}>
      {/* cuerpo metálico */}
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: on
            ? 'linear-gradient(145deg, #fde68a 0%, #f59e0b 55%, #b45309 100%)'
            : 'linear-gradient(145deg, #cbd5e1 0%, #94a3b8 55%, #64748b 100%)',
          boxShadow: on
            ? 'inset 0 1.5px 2px rgb(255 255 255 / 0.7), inset 0 -3px 4px rgb(120 53 15 / 0.45), 0 2px 8px -2px rgb(180 83 9 / 0.5)'
            : 'inset 0 1.5px 2px rgb(255 255 255 / 0.35), inset 0 -3px 4px rgb(30 41 59 / 0.35)',
        }}
      />
      {/* aros del bisel, imitan el borde grabado de una medalla real */}
      <span className="absolute rounded-full" style={{ inset: Math.max(1, size * 0.08), border: `1px solid ${on ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)'}` }} />
      <span className="absolute rounded-full" style={{ inset: Math.max(2, size * 0.18), border: `1px solid ${on ? 'rgba(120,53,15,0.35)' : 'rgba(30,41,59,0.2)'}` }} />
      {/* brillo diagonal fijo — sugiere superficie pulida sin animar nada */}
      <span className="absolute inset-0 overflow-hidden rounded-full" aria-hidden="true">
        <span
          className="absolute"
          style={{ width: '38%', height: '160%', left: '-6%', top: '-30%', transform: 'rotate(20deg)', background: on ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.22)' }}
        />
      </span>
      <Icon size={iconSize} strokeWidth={on ? 2.1 : 1.6} className={`relative ${on ? 'text-amber-950' : 'text-slate-600 dark:text-slate-300'}`} />
      {!on && (
        <span
          className="absolute flex items-center justify-center rounded-full border border-line bg-card2 text-ink3 shadow-sm"
          style={{ width: lockSize, height: lockSize, right: -lockSize * 0.12, bottom: -lockSize * 0.12 }}
        >
          <Lock size={Math.round(lockSize * 0.56)} />
        </span>
      )}
    </span>
  )
}

// ── Arco de logros sobre el avatar ───────────────────────
// 9 sockets en semicírculo; las medallas se incrustan desde el centro
// hacia afuera en el orden en que se desbloquean.
const ARC_ANGLES = [90, 112, 68, 134, 46, 156, 24, 178, 2] // centro → afuera
function BadgeArc({ badges, unlocks, onTap, children }) {
  const unlocked = badges.filter(b => b.on).sort((a, b) => (unlocks[a.label] || 0) - (unlocks[b.label] || 0))
  const locked = badges.filter(b => !b.on)
  const ordered = [...unlocked, ...locked] // ordered[i] ocupa el socket ARC_ANGLES[i]
  const R = 92

  return (
    <div className="relative mx-auto" style={{ width: 300, height: 178 }}>
      {ordered.map((b, i) => {
        const rad = (ARC_ANGLES[i] * Math.PI) / 180
        const x = 150 + R * Math.cos(rad)
        const y = 118 - R * Math.sin(rad)
        return (
          <button
            key={b.label}
            onClick={() => onTap(b)}
            title={b.label}
            aria-label={b.label}
            className="absolute flex h-9 w-9 items-center justify-center transition-transform active:scale-90"
            style={{ left: x - 18, top: y - 18 }}
          >
            <Medal icon={b.icon} on={b.on} size={36} />
          </button>
        )
      })}
      <div className="absolute left-1/2 top-[118px] -translate-x-1/2 -translate-y-1/4">{children}</div>
    </div>
  )
}

// ── Modal de detalle de un logro ─────────────────────────
// Reutiliza el Sheet compartido (mismo patrón de backdrop + cierre +
// comportamiento mobile/desktop que el resto de la app) — la "ceremonia"
// se logra con lo de adentro: la medalla grande con un resplandor ámbar
// detrás (solo si está desbloqueada) y una pequeña animación de aparición.
function BadgeSheet({ badge, unlocks, onClose }) {
  if (!badge) return null
  const ts = unlocks[badge.label]
  const unlockedDate = ts ? new Date(ts).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : null

  return (
    <Sheet open={!!badge} onClose={onClose} title={badge.label}>
      <div className="flex flex-col items-center pb-1 pt-1 text-center">
        <div className="relative mb-4 flex h-28 w-28 items-center justify-center">
          {badge.on && <span className="medal-glow absolute inset-0 rounded-full bg-amber-400/30 blur-xl" aria-hidden="true" />}
          <span className="medal-pop relative">
            <Medal icon={badge.icon} on={badge.on} size={96} />
          </span>
        </div>

        <p className="max-w-[280px] text-[13px] leading-relaxed text-ink2">
          {badge.on ? badge.desc : <>Cómo desbloquearlo: <span className="text-ink">{badge.desc}</span></>}
        </p>

        <div className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold ${
          badge.on
            ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400'
            : 'border-line bg-card2 text-ink3'
        }`}>
          {badge.on ? <Trophy size={13} /> : <Lock size={12} />}
          {badge.on ? `Desbloqueado${unlockedDate ? ' · ' + unlockedDate : ''}` : 'Aún no desbloqueado'}
        </div>
      </div>
    </Sheet>
  )
}

// Importar un respaldo JSON exportado desde la app
function ImportRow() {
  const s = useStore()
  const onFile = e => {
    const file = e.target.files[0]; if (!file) return
    const reader = new FileReader()
    reader.onload = async ev => {
      try {
        const data = JSON.parse(ev.target.result)
        if (!data.profile || !data.nutrition) throw new Error()
        if (!(await ask('¿Restaurar este respaldo? Reemplazará tus datos actuales.', { confirmLabel: 'Restaurar' }))) return
        // Solo claves conocidas y del tipo correcto — un archivo editado a
        // mano no puede inyectar campos arbitrarios en el estado.
        s.patch(sanitizeBackup(data))
        s.toast('Respaldo restaurado', 'ok')
      } catch {
        s.toast('El archivo no es un respaldo válido de Zestly', 'err')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }
  return (
    <label className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left">
      <Upload size={17} className="shrink-0 text-ink2" />
      <span className="flex-1 text-[13px] font-medium">Importar respaldo (JSON)</span>
      <input type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
    </label>
  )
}

// Recordatorios diarios (frases motivadoras, datos curiosos, registrar
// comida/entrenar) — requiere sesión de Google porque la suscripción se
// guarda en Firestore (users sin cuenta no sincronizan, así que GitHub
// Actions no tendría dónde encontrarla para enviar el push).
function NotificationsRow({ loggedIn, toast }) {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { isPushSubscribed().then(setOn) }, [])

  const toggle = async () => {
    if (!loggedIn) { toast('Inicia sesión con Google primero', 'err'); return }
    if (!pushSupported()) { toast('Tu navegador no soporta notificaciones', 'err'); return }
    setBusy(true)
    try {
      if (on) { await unsubscribeFromPush(); setOn(false); toast('Notificaciones desactivadas', 'ok') }
      else { await subscribeToPush(); setOn(true); toast('Notificaciones activadas', 'ok') }
    } catch (e) {
      toast(e.message.slice(0, 60), 'err')
    }
    setBusy(false)
  }

  return (
    <Row icon={Bell} label="Recordatorios diarios">
      <button
        onClick={toggle} disabled={busy}
        className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-brand-600' : 'bg-line'}`}
        aria-label="Activar notificaciones"
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </Row>
  )
}

function Row({ icon: Icon, label, children, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left">
      <Icon size={17} className="shrink-0 text-ink2" />
      <span className="flex-1 text-[13px] font-medium">{label}</span>
      {children}
    </Tag>
  )
}

function exportJSON(s) {
  const blob = new Blob([JSON.stringify(serializable(s), null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'zestly_backup.json'; a.click()
  s.toast('Backup descargado', 'ok')
}

function exportCSV(s) {
  const wl = s.workoutLogs || []
  if (!wl.length) { s.toast('Aún no tienes entrenamientos registrados', 'err'); return }
  const rows = [['fecha', 'sesion', 'ejercicio', 'set', 'peso_kg', 'reps', 'pr']]
  wl.forEach(l => l.exercises.forEach(e => e.sets.forEach((st, i) =>
    rows.push([l.date, l.name, exName(e.exerciseId), i + 1, st.w || 0, st.r || 0, e.pr ? 'si' : '']))))
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'zestly_entrenos.csv'; a.click()
  s.toast('CSV descargado', 'ok')
}

function exportNutritionCSV(s) {
  const rows = [['fecha', 'kcal', 'proteina_g', 'carbos_g', 'grasas_g', 'agua_vasos']]
  ;(s.log || []).forEach(l => rows.push([l.date, l.kcal || 0, l.prot || 0, l.carb || 0, l.fat || 0, l.water || 0]))
  rows.push([new Date().toDateString() + ' (hoy)', s.today.kcal, s.today.prot, s.today.carb, s.today.fat, s.today.water])
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = 'zestly_nutricion.csv'; a.click()
  s.toast('CSV de nutrición descargado', 'ok')
}

function EditProfileSheet({ open, onClose }) {
  const s = useStore()
  const [p, setP] = useState(null)
  useEffect(() => { setP(open ? { ...useStore.getState().profile } : null) }, [open])
  if (!p) return null
  const upd = (k, v) => setP(prev => ({ ...prev, [k]: v }))

  const save = () => {
    s.patch({ profile: p, nutrition: calcNutrition(p) })
    s.toast('Datos actualizados — metas recalculadas', 'ok')
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title="Editar perfil" subtitle="Al guardar se recalculan tus metas nutricionales">
      <div className="flex flex-col gap-3">
        <Input placeholder="Nombre" value={p.name} onChange={e => upd('name', e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <Chip on={p.sex === 'male'} onClick={() => upd('sex', 'male')} className="!py-2.5">Hombre</Chip>
          <Chip on={p.sex === 'female'} onClick={() => upd('sex', 'female')} className="!py-2.5">Mujer</Chip>
        </div>
        {[['age', 'Edad', 'años', 1], ['height', 'Altura', 'cm', 1], ['weight', 'Peso', 'kg', 0.5]].map(([k, label, unit, step]) => (
          <div key={k} className="flex items-center justify-between rounded-xl border border-line bg-card px-4 py-2">
            <span className="text-sm text-ink2">{label}</span>
            <div className="flex items-center gap-2">
              <button className="h-8 w-8 rounded-full border border-line text-ink2" onClick={() => upd(k, Math.max(1, +(p[k] - step).toFixed(1)))}>−</button>
              <input type="number" value={p[k]} onChange={e => upd(k, parseFloat(e.target.value) || 0)}
                className="w-16 bg-transparent text-center font-display text-lg font-bold text-brand-600 outline-none" />
              <button className="h-8 w-8 rounded-full bg-brand-600 text-white" onClick={() => upd(k, +(p[k] + step).toFixed(1))}>+</button>
              <span className="w-8 text-xs text-ink3">{unit}</span>
            </div>
          </div>
        ))}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-ink2">Objetivo</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(GOALS).map(([v, label]) => <Chip key={v} on={p.goal === v} onClick={() => upd('goal', v)}>{label}</Chip>)}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-ink2">Actividad</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ACTIVITIES).map(([v, label]) => <Chip key={v} on={p.activity === v} onClick={() => upd('activity', v)}>{label}</Chip>)}
          </div>
        </div>
      </div>
      <Button className="mt-4" onClick={save}>Guardar cambios</Button>
    </Sheet>
  )
}

// Sheet reutilizable para configurar la clave IA — la usa también Onboarding
// como paso del recorrido inicial, no solo Perfil.
export function KeySetup({ onSaved }) {
  const s = useStore()
  const [val, setVal] = useState('')

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) setVal(text.trim())
    } catch {
      s.toast('No se pudo leer el portapapeles — pégala manualmente', 'err')
    }
  }

  const save = () => {
    if (val.length < 10) { s.toast('Clave inválida — verifica que la copiaste completa', 'err'); return }
    setKey(val)
    s.patch({}) // dispara persist + sync para llevar la clave a Firestore
    s.toast('IA activada correctamente', 'ok')
    setVal('')
    onSaved?.()
  }

  return (
    <div>
      <div className="card mb-3 p-3.5 text-xs leading-relaxed text-ink2">
        1. Entra a <b>console.groq.com/keys</b> — inicia sesión con Google, GitHub o tu correo (no pide tarjeta)<br />
        2. Create API Key → copia la clave<br />
        <span className="text-ink3">Se guarda solo en tu dispositivo y en tu cuenta — nadie más la ve.</span>
      </div>
      <Button variant="ghost" className="mb-2 flex items-center justify-center gap-1.5 !py-2.5" onClick={() => window.open('https://console.groq.com/keys', '_blank')}>
        <ExternalLink size={14} /> Abrir console.groq.com/keys
      </Button>
      <div className="flex gap-2">
        <Input className="flex-1" placeholder="Pega tu clave..." value={val} onChange={e => setVal(e.target.value.trim())} />
        <button onClick={paste} className="shrink-0 rounded-xl border border-line bg-card px-3.5 text-ink2 active:scale-95" aria-label="Pegar desde el portapapeles">
          <Clipboard size={16} />
        </button>
      </div>
      <Button className="mt-3" onClick={save}>Guardar y activar IA</Button>
    </div>
  )
}

function KeySheet({ open, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="Clave IA" subtitle="Activa el coach, el análisis de comidas, las recetas y el escaneo de fotos">
      <KeySetup onSaved={onClose} />
    </Sheet>
  )
}
