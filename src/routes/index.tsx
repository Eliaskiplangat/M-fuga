import { useEffect, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { authInfo, changePassword, closeBatch, compareData, createBatch, deleteBatch, deleteEntry, getBatch, listAccounts, listBatches, logout, me, reopenBatch, resetPassword, signIn, signUp, updateBatch, updateEntry } from '../api'
import { CATS, GUIDE, SEC, SOLD_AS, VACC, ageDays, money, phasesOf, stats, type Batch, type Entry, type Field } from '../lib/calc'
import { toExcel, toPdf } from '../lib/export'
import { APP_NAME, APP_TAGLINE } from '../lib/brand'
import { getLang, initLang, setLang, tr } from '../lib/i18n'
import { useLang } from '../lib/useLang'
import { clearLocal, isOffline, parsePending, pendingRaw, readCache, rememberUser, removePending, saveCache, saveEntry, subscribe, syncPending, updatePending, type NewEntry } from '../lib/offline'
import { disablePush, enablePush, pushSupported, refreshPush } from '../lib/push'

const GROUPS: { id: string; label: string; subs: [string, string][] }[] = [
  { id: 'home', label: 'Home', subs: [['home', 'This batch'], ['compare', 'Compare']] },
  { id: 'feed', label: 'Feed', subs: [['feed', 'Feed']] },
  { id: 'flock', label: 'Flock', subs: [['mort', 'Deaths'], ['weight', 'Weight']] },
  { id: 'health', label: 'Health', subs: [['vacc', 'Vaccines'], ['med', 'Medicines']] },
  { id: 'money', label: 'Money', subs: [['slaughter', 'Butchery'], ['sale', 'Sales'], ['cost', 'Costs']] },
  { id: 'more', label: 'More', subs: [] },
]
const ICONS: Record<string, string[]> = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  feed: ['M6 8h12l1.5 12H4.5z', 'M9 8a3 3 0 0 1 6 0', 'M9 14h6'],
  flock: ['M12 3c3.5 0 6.5 5.5 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 3 12 3z'],
  health: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 8v8', 'M8 12h8'],
  money: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v10', 'M9.5 10c0-1.1 1.1-1.8 2.5-1.8s2.5.7 2.5 1.8-1.1 1.5-2.5 1.9-2.5.8-2.5 1.9 1.1 1.8 2.5 1.8 2.5-.7 2.5-1.8'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
}
const COLORS = ['var(--g)', 'var(--a)', '#5B7C99', '#8A5A83', '#7A8B3C', '#B0645A', '#4B8F8C', '#8C7A5B']
const today = () => new Date().toISOString().slice(0, 10)
const toast = (m: string) => window.dispatchEvent(new CustomEvent('toast', { detail: m }))
const QUEUED = 'Saved on this phone. It will upload when you are back online.'

type User = { id: string; name: string; admin: boolean }
type Loaded = { user: User | null; batches: Batch[]; data: { batch: Batch | null; entries: Entry[] } | null; offline: boolean }

async function fetchAll(b?: string): Promise<Loaded> {
  const user = await me()
  if (!user) return { user: null, batches: [], data: null, offline: false }
  const batches = await listBatches()
  const id = b && batches.some(x => x.id === b) ? b : batches[0]?.id
  const data = id ? await getBatch({ data: id }) : null
  return { user, batches, data, offline: false }
}

export const Route = createFileRoute('/')({
  validateSearch: (s: Record<string, unknown>) => ({
    b: typeof s.b === 'string' ? s.b : undefined,
    tab: typeof s.tab === 'string' ? s.tab : undefined,
    sub: typeof s.sub === 'string' ? s.sub : undefined,
  }),
  loaderDeps: ({ search }) => ({ b: search.b }),
  loader: async ({ deps }): Promise<Loaded> => {
    try {
      const r = await fetchAll(deps.b)
      if (typeof window !== 'undefined' && r.user) {
        saveCache('default', r)
        if (r.data?.batch) saveCache(r.data.batch.id, r)
      }
      return r
    } catch (e) {
      if (typeof window !== 'undefined' && isOffline(e)) {
        const c = readCache<Loaded>(deps.b ?? 'default') ?? readCache<Loaded>('default')
        if (c) return { ...c, offline: true }
      }
      throw e
    }
  },
  component: App,
})

function useAction() {
  const router = useRouter()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => {
    setErr(''); setBusy(true)
    try { await fn(); await router.invalidate() } catch (e) { setErr(isOffline(e) ? 'No internet connection.' : (e as Error).message) } finally { setBusy(false) }
  }
  return { run, err, busy }
}
const useOnline = () => useSyncExternalStore(
  cb => { addEventListener('online', cb); addEventListener('offline', cb); return () => { removeEventListener('online', cb); removeEventListener('offline', cb) } },
  () => navigator.onLine, () => true)

function precache(reg: ServiceWorkerRegistration) {
  const urls = performance.getEntriesByType('resource').map(e => e.name)
    .filter(u => u.startsWith(location.origin) && !u.includes('/_serverFn'))
  reg.active?.postMessage({ type: 'precache', urls: [location.origin + '/', ...urls] })
}

type Diag = { supported: boolean; registered: boolean; controlling: boolean; page: boolean; code: boolean; err: string }

function OfflineStatus() {
  const [d, setD] = useState<Diag | null>(null)
  const check = async () => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) {
      return setD({ supported: false, registered: false, controlling: false, page: false, code: false, err: '' })
    }
    let registered = false
    try { registered = !!(await navigator.serviceWorker.getRegistration()) } catch { /* ignore */ }
    const page = !!(await caches.match('/', { ignoreSearch: true }))
    const script = performance.getEntriesByType('resource').map(e => e.name).find(u => /\/assets\/.*\.js$/.test(u))
    const code = script ? !!(await caches.match(script)) : false
    let err = ''
    try { err = localStorage.getItem('bfm.swerr') ?? '' } catch { /* ignore */ }
    setD({ supported: true, registered, controlling: !!navigator.serviceWorker.controller, page, code, err })
  }
  useEffect(() => { check() }, [])
  const prepare = async () => {
    setD(null)
    try { precache(await navigator.serviceWorker.ready) } catch { /* ignore */ }
    setTimeout(check, 2500)
  }
  const ready = !!d && d.supported && d.registered && d.controlling && d.page && d.code
  const row = (ok: boolean, label: string) => <li key={label} style={{ color: ok ? 'var(--g)' : 'var(--bad)' }}>{ok ? '✓' : '✗'} {label}</li>
  return (
    <div className="card">
      <h2 style={{ marginBottom: 8 }}>{tr('Offline mode')}</h2>
      {!d && <p className="mut" style={{ margin: 0 }}>{tr('Checking...')}</p>}
      {d && !d.supported && <p className="mut" style={{ margin: 0 }}>{tr('Offline mode is not available in this browser.')}</p>}
      {ready && <span className="chip">{tr('Ready for offline use')}</span>}
      {d && d.supported && !ready && (
        <>
          <p className="mut">{tr('Not ready yet. Stay connected, tap the button, then close and reopen the app.')}</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 10px', fontSize: '.9rem' }}>
            {row(d.registered, 'App worker installed')}
            {row(d.controlling, 'App worker running on this page')}
            {row(d.page, 'Page saved')}
            {row(d.code, 'Scripts saved')}
          </ul>
          {d.err && <p className="err" style={{ fontSize: '.85rem' }}>{d.err}</p>}
          <button className="btn sm" onClick={prepare}>{tr('Prepare for offline use')}</button>
        </>
      )}
    </div>
  )
}

function Icon({ n }: { n: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n].map((d, i) => <path key={i} d={d} />)}</svg>
}
function Toast() {
  const [m, setM] = useState('')
  useEffect(() => {
    let t = 0
    const h = (e: Event) => { setM((e as CustomEvent<string>).detail); clearTimeout(t); t = window.setTimeout(() => setM(''), 2800) }
    addEventListener('toast', h)
    return () => { removeEventListener('toast', h); clearTimeout(t) }
  }, [])
  return m ? <div className="toast" role="status">{m}</div> : null
}
function LangToggle() {
  const lang = useLang()
  return (
    <div className="seg" style={{ marginBottom: 0 }} role="group" aria-label="Language">
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
      <button className={lang === 'sw' ? 'on' : ''} onClick={() => setLang('sw')}>Kiswahili</button>
    </div>
  )
}

function App() {
  const d0 = Route.useLoaderData()
  const { b: bParam, tab, sub } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const online = useOnline()
  useLang()
  const praw = useSyncExternalStore(subscribe, pendingRaw, () => '[]')
  const [adding, setAdding] = useState(false)
  const [fallback, setFallback] = useState<Loaded | null>(null)
  const d = fallback ?? d0

  useEffect(() => { initLang() }, [])
  // Any fresh load of data replaces the saved copy
  useEffect(() => { setFallback(null) }, [d0])
  // Opened with no connection: the page saved by the browser can be out of date (or the sign-in page),
  // so prefer the copy of your farm data that this phone saved last
  useEffect(() => {
    if (navigator.onLine) return
    const c = readCache<Loaded>(bParam ?? 'default') ?? readCache<Loaded>('default')
    if (c?.user) setFallback({ ...c, offline: true })
  }, [])
  useEffect(() => {
    const back = () => { if (fallback) { setFallback(null); router.invalidate() } }
    addEventListener('online', back)
    return () => removeEventListener('online', back)
  }, [fallback, router])
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js')
      .then(() => { try { localStorage.removeItem('bfm.swerr') } catch { /* ignore */ } })
      .catch(e => { try { localStorage.setItem('bfm.swerr', String(e)) } catch { /* ignore */ } })
    navigator.serviceWorker.ready.then(precache).catch(() => {})
  }, [])
  useEffect(() => {
    const go = () => syncPending().then(n => {
      if (n) { toast(tr(n === 1 ? 'Uploaded {n} saved entry' : 'Uploaded {n} saved entries', { n })); router.invalidate() }
    })
    go(); addEventListener('online', go)
    return () => removeEventListener('online', go)
  }, [router])

  if (!d.user) return <Login />
  const user = d.user
  const batch = d.data?.batch ?? null
  const pend = parsePending(praw).filter(p => p.batch_id === batch?.id).map(p => ({
    id: p.id, batch_id: p.batch_id, kind: p.kind, date: p.date, label: p.label ?? '', qty: p.qty ?? 0,
    amount: p.amount ?? 0, note: p.note ?? '', by: user.name, pending: true })) as Entry[]
  const entries = [...pend, ...(d.data?.entries ?? [])]
  const group = GROUPS.find(g => g.id === tab) ?? GROUPS[0]
  const kind = group.subs.find(s => s[0] === sub)?.[0] ?? group.subs[0]?.[0]
  const go = (id: string) => { navigate({ search: p => ({ ...p, tab: id, sub: undefined }) }); scrollTo(0, 0) }

  return (
    <div className="app">
      <nav className="nav" aria-label="Main">
        <div className="brand">{APP_NAME}</div>
        {GROUPS.map(g => (
          <button key={g.id} className={g.id === group.id ? 'on' : ''} onClick={() => go(g.id)} aria-current={g.id === group.id ? 'page' : undefined}>
            <Icon n={g.id} /><span>{tr(g.label)}</span>
          </button>
        ))}
      </nav>
      <div>
        <header className="top">
          <select aria-label={tr('Choose batch')} value={batch?.id ?? ''} onChange={e => navigate({ search: p => ({ ...p, b: e.target.value }) })}>
            {d.batches.length === 0 && <option value="">{tr('No batch yet')}</option>}
            {d.batches.map(b => <option key={b.id} value={b.id}>{b.name}{b.closed_at ? ` (${tr('closed')})` : ''}</option>)}
          </select>
          <button className="btn sm" onClick={() => setAdding(true)}>{tr('+ Batch')}</button>
        </header>
        {(!online || d.offline) && (
          <div className="banner" role="status">
            {tr('You are offline. New entries are saved on this phone and uploaded when you reconnect.')}
            {pend.length > 0 && ' ' + tr('Waiting to upload: {n}.', { n: pend.length })}
          </div>
        )}
        <main>
          {(adding || !batch) && group.id !== 'more' && (
            <NewBatch first={!batch} batches={d.batches} onDone={id => { setAdding(false); navigate({ search: { b: id, tab: 'home' } }) }} onCancel={() => setAdding(false)} />
          )}
          {(batch || d.batches.length > 0) && group.subs.length > 1 && (
            <div className="seg" role="tablist">
              {group.subs.map(([k, l]) => (
                <button key={k} role="tab" aria-selected={k === kind} className={k === kind ? 'on' : ''} onClick={() => navigate({ search: p => ({ ...p, sub: k }) })}>{tr(l)}</button>
              ))}
            </div>
          )}
          {batch && group.id === 'home' && kind === 'home' && <Home b={batch} es={entries} />}
          {group.id === 'home' && kind === 'compare' && d.batches.length > 0 && <Compare count={d.batches.length} />}
          {batch && kind && SEC[kind] && <Section key={kind + batch.id} b={batch} es={entries} kind={kind} />}
          {group.id === 'more' && <More user={user} b={batch} es={entries} />}
        </main>
      </div>
      <Toast />
    </div>
  )
}

function Login() {
  const { run, err, busy } = useAction()
  const online = useOnline()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [needsCode, setNeedsCode] = useState(false)
  useLang()
  useEffect(() => { initLang() }, [])
  useEffect(() => { authInfo().then(i => setNeedsCode(i.needsCode)).catch(() => {}) }, [])
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const ident = String(f.get('ident')), password = String(f.get('password'))
    run(async () => {
      const u = mode === 'in'
        ? await signIn({ data: { ident, password } })
        : await signUp({ data: { name: String(f.get('name')), ident, password, code: String(f.get('code') ?? '') } })
      rememberUser(u.id)
    })
  }
  return (
    <div className="login"><form className="card" onSubmit={submit} key={mode}>
      <div className="langbar"><LangToggle /></div>
      <h1>{APP_NAME}</h1>
      <p style={{ margin: '2px 0 12px', fontWeight: 600, color: 'var(--g)' }}>{tr(APP_TAGLINE)}</p>
      <div className="seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>{tr('Sign in')}</button>
        <button type="button" role="tab" aria-selected={mode === 'up'} className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>{tr('Create account')}</button>
      </div>
      <p className="mut">{tr(mode === 'in' ? 'Sign in with your email or phone number and password.' : 'Create your own account. Your records stay private to you.')}</p>
      {mode === 'up' && <label style={{ marginBottom: 10 }}>{tr('Your name')}<input name="name" required autoComplete="name" /></label>}
      <label>{tr('Email or phone number')}<input name="ident" required autoComplete="username" autoCapitalize="none" /></label>
      <label style={{ marginTop: 10 }}>{tr('Password')}
        <input name="password" type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
      {mode === 'up' && <small>{tr('At least 8 characters')}</small>}
      {mode === 'up' && needsCode && <label style={{ marginTop: 10 }}>{tr('Invitation code')}<input name="code" required autoCapitalize="none" /></label>}
      {err && <p className="err" style={{ marginTop: 10 }}>{tr(err)}</p>}
      {!online && <p className="mut" style={{ marginTop: 10 }}>{tr('You need an internet connection to sign in. After that, the app works offline.')}</p>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy}>{tr(mode === 'in' ? 'Sign in' : 'Create account')}</button>
    </form></div>
  )
}

// Next name in order: finds the highest number at the end of existing batch names and adds one (Batch 1, Batch 2, ...)
function nextBatchName(batches: Batch[]) {
  const top = batches.reduce((m, x) => Math.max(m, Number(x.name.match(/(\d+)\s*$/)?.[1] ?? 0)), 0)
  return `${tr('Batch')} ${Math.max(top, batches.length) + 1}`
}

function BatchFields({ b, defaultName }: { b?: Batch; defaultName?: string }) {
  return (
    <>
      <div className="grid">
        <label>{tr('Batch name')}<input name="name" defaultValue={b?.name ?? defaultName ?? 'Batch 1'} /></label>
        <label>{tr('Date chicks arrived')}<input name="date" type="date" defaultValue={b?.date ?? today()} required /></label>
        <label>{tr('Number of chicks')}<input name="chicks" type="number" inputMode="numeric" min="1" defaultValue={b?.chicks} required /></label>
        <label>{tr('Price per chick')}<input name="price" type="number" inputMode="decimal" min="0" step="any" defaultValue={b?.price} /></label>
        <label>{tr('Feeding programme')}
          <select name="phases" defaultValue={b?.phases ?? 3}><option value="3">{tr('Three-phase')}</option><option value="2">{tr('Two-phase')}</option></select></label>
        <label>{tr('Feed bag size (kg)')}<input name="bag" type="number" inputMode="decimal" min="1" step="any" defaultValue={b?.bag_kg ?? 50} /></label>
      </div>
    </>
  )
}
const batchData = (f: FormData) => ({
  name: String(f.get('name')), date: String(f.get('date')), chicks: Number(f.get('chicks')), price: Number(f.get('price')),
  phases: Number(f.get('phases')), bag_kg: Number(f.get('bag')),
})

function NewBatch({ first, batches, onDone, onCancel }: { first: boolean; batches: Batch[]; onDone: (id: string) => void; onCancel: () => void }) {
  const { run, err, busy } = useAction()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run(async () => { const id = await createBatch({ data: batchData(f) }); toast(tr('Batch created')); onDone(id) })
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginBottom: 12 }}>{tr(first ? 'Add your first batch' : 'New batch')}</h2>
      <BatchFields defaultName={nextBatchName(batches)} />
      {err && <p className="err">{tr(err)}</p>}
      <div className="grid" style={{ marginBottom: 0 }}>
        <button type="button" className="btn" onClick={onCancel}>{tr('Cancel')}</button>
        <button className="btn primary" disabled={busy}>{tr('Save batch')}</button>
      </div>
    </form>
  )
}

function EditBatch({ b }: { b: Batch }) {
  const { run, err, busy } = useAction()
  const [open, setOpen] = useState(false)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run(async () => { await updateBatch({ data: { id: b.id, ...batchData(f) } }); toast(tr('Batch updated')); setOpen(false) })
  }
  return (
    <div className="card">
      <div className="sec-head" style={{ marginBottom: open ? 12 : 0 }}>
        <h2>{tr('Edit batch details')}</h2>
        <button className="btn sm" onClick={() => setOpen(o => !o)} aria-expanded={open}>{tr(open ? 'Close' : 'Edit')}</button>
      </div>
      <div className={`collapse ${open ? 'open' : ''}`}><div>
        <form key={b.id + b.chicks + b.date} onSubmit={submit}>
          <BatchFields b={b} />
          {err && <p className="err">{tr(err)}</p>}
          <button className="btn primary block" disabled={busy}>{tr('Save changes')}</button>
        </form>
      </div></div>
    </div>
  )
}

function AlertsButton() {
  const lang = useLang()
  const [state, setState] = useState<'none' | 'off' | 'on' | 'denied'>('none')
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!pushSupported()) return
    if (Notification.permission === 'denied') { setState('denied'); return }
    refreshPush(getLang()).then(on => setState(on ? 'on' : 'off')).catch(() => {})
  }, [lang])
  const turnOn = async () => { setErr(''); try { await enablePush(getLang()); setState('on') } catch (e) { setErr((e as Error).message) } }
  const turnOff = async () => { setErr(''); try { await disablePush(); setState('off') } catch (e) { setErr((e as Error).message) } }
  if (state === 'none') return null
  if (state === 'denied') return <small>{tr('Alerts are blocked in your browser settings.')}</small>
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {state === 'on'
        ? <><span className="chip">{tr('Phone alerts on')}</span><button className="link edit" onClick={turnOff}>{tr('Turn off')}</button></>
        : <button className="btn sm" onClick={turnOn}>{tr('Turn on phone alerts')}</button>}
      {err && <small className="err">{tr(err)}</small>}
    </span>
  )
}

function VaccList({ b, es, all }: { b: Batch; es: Entry[]; all?: boolean }) {
  const { run, busy } = useAction()
  const age = ageDays(b)
  const done = new Map(es.filter(e => e.kind === 'vacc').map(e => [e.label, e]))
  const items = VACC.map(v => {
    const rec = done.get(v.name), diff = v.day - age
    const st = rec ? 'done' : diff < 0 ? 'overdue' : diff === 0 ? 'today' : diff <= 3 ? 'soon' : 'later'
    return { ...v, rec, diff, st }
  }).filter(i => all || ['overdue', 'today', 'soon'].includes(i.st))
  if (!items.length) return <p className="mut">{tr('Nothing due in the next 3 days.')}</p>
  const text = (i: (typeof items)[number]) =>
    i.st === 'done' ? tr('Given {date}', { date: i.rec!.date })
    : b.closed_at ? tr('Not given')
    : i.st === 'overdue' ? tr(i.diff === -1 ? '{n} day overdue' : '{n} days overdue', { n: -i.diff })
    : i.st === 'today' ? tr('Due today')
    : i.st === 'soon' ? tr(i.diff === 1 ? 'Due in {n} day' : 'Due in {n} days', { n: i.diff })
    : tr('In {n} days', { n: i.diff })
  const mark = (name: string) => run(async () => {
    const r = await saveEntry({ batch_id: b.id, kind: 'vacc', date: today(), label: name })
    toast(tr(r === 'saved' ? 'Marked as given' : QUEUED))
  })
  return <div>{items.map(i => (
    <div className={`vrow ${i.st}`} key={i.name}>
      <div><b>{tr(i.name)}</b><small>{tr('Day {day}, {status}', { day: i.day, status: text(i) })}</small></div>
      {i.st === 'done' ? <span className="chip">{tr('Done')}</span> : b.closed_at ? null : <button className="btn sm" disabled={busy} onClick={() => mark(i.name)}>{tr('Mark given')}</button>}
    </div>))}</div>
}

function HarvestCard({ day }: { day: number }) {
  const MAX = 49
  const late = day >= 42, ready = day >= 28
  const msg = late ? tr('Day {n}. Past the day-42 target. Feed per kg gained usually gets worse now, so sell and close this batch soon.', { n: day })
    : ready ? tr('Day {n}. Ready to sell. Aim to finish by day 42, {m} days left.', { n: day, m: 42 - day })
    : tr('Day {n}. Birds can be sold from day 28, in {m} days.', { n: day, m: 28 - day })
  return (
    <div className={late ? 'card' : 'card'}>
      <div className="sec-head" style={{ marginBottom: 4 }}>
        <h2>{tr('Harvest window')}</h2>
        <span className={late ? 'chip wait' : 'chip'}>{tr('Day {n}', { n: day })}</span>
      </div>
      <div className="hw" role="img" aria-label={msg}>
        <div className="win" style={{ left: `${(28 / MAX) * 100}%`, width: `${(14 / MAX) * 100}%` }} />
        <div className={`fill ${late ? 'late' : ''}`} style={{ width: `${Math.min(100, (day / MAX) * 100)}%` }} />
      </div>
      <div className="hwl" aria-hidden="true">
        <span style={{ left: 0, transform: 'none' }}>0</span>
        <span style={{ left: `${(28 / MAX) * 100}%` }}>{tr('Day {n}', { n: 28 })}</span>
        <span style={{ left: `${(42 / MAX) * 100}%` }}>{tr('Day {n}', { n: 42 })}</span>
      </div>
      <p style={{ margin: 0 }}>{msg}</p>
    </div>
  )
}

function CloseCard({ b, es }: { b: Batch; es: Entry[] }) {
  const { run, err, busy } = useAction()
  const [open, setOpen] = useState(false)
  const s = stats(b, es)
  const done = s.alive <= 0 && s.atButchery <= 0 && s.sold > 0
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const date = String(new FormData(e.currentTarget).get('date'))
    run(async () => { await closeBatch({ data: { id: b.id, date } }); toast(tr('Batch closed')); setOpen(false) })
  }
  return (
    <div className="card">
      {done && <div className="warn">{tr('All birds are sold. Close this batch to lock the final results.')}</div>}
      <div className="sec-head" style={{ marginBottom: open ? 8 : 0 }}>
        <h2>{tr('Close this batch')}</h2>
        <button className={`btn sm ${done ? 'primary' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open}>{tr(open ? 'Cancel' : 'Close batch')}</button>
      </div>
      <div className={`collapse ${open ? 'open' : ''}`}><div>
        <form onSubmit={submit}>
          <p className="mut">{tr('Closing locks the records so the final results cannot change by accident. You can reopen the batch later.')}</p>
          {(s.alive > 0 || s.atButchery > 0) && <div className="warn">{tr('Still on the farm: {n} birds. Still at the butchery: {m} birds.', { n: s.alive, m: s.atButchery })}</div>}
          <label>{tr('Date closed')}<input name="date" type="date" defaultValue={today()} min={b.date} required /></label>
          {err && <p className="err" style={{ marginTop: 10 }}>{tr(err)}</p>}
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy}>{tr('Confirm and close')}</button>
        </form>
      </div></div>
    </div>
  )
}

function ClosedCard({ b }: { b: Batch }) {
  const { run, busy } = useAction()
  return (
    <div className="card">
      <div className="sec-head" style={{ marginBottom: 6 }}>
        <h2>{tr('Final results')}</h2>
        <span className="chip">{tr('Closed on {date}', { date: b.closed_at! })}</span>
      </div>
      <p className="mut">{tr('This batch is closed. Reopen it to add or change records.')}</p>
      <button className="btn sm" disabled={busy} onClick={() => confirm(tr('Reopen this batch?')) && run(async () => { await reopenBatch({ data: b.id }); toast(tr('Batch reopened')) })}>{tr('Reopen batch')}</button>
    </div>
  )
}

function Home({ b, es }: { b: Batch; es: Entry[] }) {
  const s = stats(b, es)
  const navigate = Route.useNavigate()
  const closed = !!b.closed_at
  const bar = (l: string, v: number) => (
    <div className="bar"><span>{tr(l)}</span><div className="track"><i style={{ width: `${s.tot ? (v / s.tot) * 100 : 0}%` }} /></div><b>{money(v)}</b></div>
  )
  const none = tr('none yet')
  const cells: [string, string, string, string?][] = [
    [tr('On the farm'), String(s.alive), tr('of {n} chicks', { n: b.chicks })],
    [tr('At butchery'), String(s.atButchery), tr('{n} slaughtered', { n: s.slaughtered })],
    [tr('Deaths'), String(s.dead), tr('{p}% of chicks', { p: s.mp.toFixed(1) })],
    [tr('Average weight'), s.avgW ? `${s.avgW.toFixed(2)} kg` : none, tr('from latest weighing')],
    [tr('Feed conversion'), s.fcr ? s.fcr.toFixed(2) : none, tr('feed per kg gained, lower is better')],
    [tr('Feed used'), tr('{n} bags', { n: s.bags }), `${Math.round(s.feedKg)} kg`],
    [tr('Total cost'), money(s.tot), tr('{amt} per bird', { amt: money(s.cpb) })],
    [tr('Money in'), money(s.rev), tr('{n} birds sold', { n: s.sold })],
    [tr('Average per bird'), s.avgBird ? money(s.avgBird) : none, tr('money in / birds sold')],
    [tr(s.profit >= 0 ? 'Profit' : 'Loss'), money(Math.abs(s.profit)), tr('sales minus costs'), s.profit >= 0 ? 'pos' : 'neg'],
  ]
  return (
    <>
      <div className="hello"><h1>{b.name}</h1><small>{closed
        ? tr('Closed on {date} after {n} days', { date: b.closed_at!, n: ageDays(b) })
        : tr('Day {n}, started {date}, {p}-phase feeding', { n: ageDays(b), date: b.date, p: b.phases })}</small></div>
      <div className="stats">{cells.map(([l, v, h, c]) => <div className="st" key={l}><small>{l}</small><b className={c}>{v}</b><i>{h}</i></div>)}</div>
      {closed ? <ClosedCard b={b} /> : s.alive > 0 && <HarvestCard day={ageDays(b)} />}
      {s.mp > 5 && <div className="warn">{tr('Deaths are above 5% of chicks. Check brooding temperature, water and ventilation, and talk to a vet.')}</div>}
      <div className="two">
        {!closed && s.alive > 0 && (
          <div className="card">
            <div className="sec-head"><h2>{tr('Vaccinations due')}</h2><AlertsButton /></div>
            <VaccList b={b} es={es} />
            <button className="btn sm" onClick={() => navigate({ search: p => ({ ...p, tab: 'health', sub: 'vacc' }) })}>{tr('See full schedule')}</button>
          </div>
        )}
        <div className="card">
          <h2 style={{ marginBottom: 6 }}>{tr('Where the money went')}</h2>
          {bar('Chicks', s.chickC)}{bar('Feed', s.feedC)}{bar('Medicine', s.medC)}{bar('Other', s.othC)}
        </div>
      </div>
      {!closed && <CloseCard b={b} es={es} />}
    </>
  )
}

type Line = { name: string; color: string; pts: [number, number][] }
const weightPts = (b: Batch, es: Entry[]) => es.filter(e => e.kind === 'weight')
  .map(e => [Math.max(0, Math.round((new Date(e.date).getTime() - new Date(b.date).getTime()) / 864e5)), e.qty] as [number, number])
  .sort((p, q) => p[0] - q[0])

function GrowthCard({ title, lines, hint }: { title: string; lines: Line[]; hint?: string }) {
  const all = lines.flatMap(l => l.pts)
  const maxD = Math.max(42, ...all.map(p => p[0])), maxW = Math.max(3, ...all.map(p => p[1]))
  const W = 340, H = 180, L = 32, R = 8, T = 8, Bm = 24
  const x = (d: number) => L + (d / maxD) * (W - L - R), y = (w: number) => H - Bm - (w / maxW) * (H - T - Bm)
  const path = (a: [number, number][]) => a.map(([d, w], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(w).toFixed(1)}`).join('')
  return (
    <div className="card">
      <h2 style={{ marginBottom: 8 }}>{title}</h2>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Average weight by day compared with a typical growth guide')}>
        {[0, 1, 2, 3].filter(g => g <= maxW).map(g => <g key={g}><line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--line)" /><text x={L - 6} y={y(g) + 3} textAnchor="end">{g}</text></g>)}
        {Array.from({ length: Math.floor(maxD / 7) + 1 }, (_, i) => i * 7).map(d => <text key={d} x={x(d)} y={H - 8} textAnchor="middle">{d}</text>)}
        <path d={path(GUIDE)} fill="none" stroke="var(--mut)" strokeWidth="2" strokeDasharray="5 4" />
        {lines.filter(l => l.pts.length).map(l => <path key={l.name} d={path(l.pts)} fill="none" stroke={l.color} strokeWidth="3" strokeLinejoin="round" />)}
        {lines.map(l => l.pts.map(([d, w], i) => <circle key={l.name + i} cx={x(d)} cy={y(w)} r="4" fill={l.color}><title>{`${l.name}, ${tr('Day {n}', { n: d })}: ${w} kg`}</title></circle>))}
      </svg>
      <div className="legend">
        {lines.map(l => <span className="c" key={l.name} style={{ '--c': l.color } as CSSProperties}>{l.name}</span>)}
        <span className="g">{tr('Typical guide, check your breed chart')}</span>
      </div>
      {hint && <small>{hint}</small>}
    </div>
  )
}

type Metric = { id: string; label: string; fn: (s: ReturnType<typeof stats>) => number; fmt: (n: number) => string; better: 'low' | 'high'; needsData?: boolean }
const METRICS: Metric[] = [
  { id: 'cpb', label: 'Cost per bird', fn: s => s.cpb, fmt: money, better: 'low' },
  { id: 'mp', label: 'Deaths %', fn: s => s.mp, fmt: n => n.toFixed(1) + '%', better: 'low' },
  { id: 'fcr', label: 'Feed conversion', fn: s => s.fcr, fmt: n => n.toFixed(2), better: 'low', needsData: true },
  { id: 'avgW', label: 'Average weight', fn: s => s.avgW, fmt: n => n.toFixed(2) + ' kg', better: 'high', needsData: true },
  { id: 'avgBird', label: 'Money per bird', fn: s => s.avgBird, fmt: money, better: 'high', needsData: true },
  { id: 'profit', label: 'Profit', fn: s => s.profit, fmt: money, better: 'high' },
]

function Compare({ count }: { count: number }) {
  const online = useOnline()
  const [data, setData] = useState<{ batches: Batch[]; entries: Entry[] } | null>(null)
  const [err, setErr] = useState('')
  const [metric, setMetric] = useState('cpb')
  useEffect(() => {
    if (!online) return
    setErr('')
    compareData().then(setData).catch(e => setErr((e as Error).message))
  }, [online, count])

  if (!online) return <div className="card"><p className="mut" style={{ margin: 0 }}>{tr('Comparing batches needs an internet connection.')}</p></div>
  if (err) return <p className="err">{tr(err)}</p>
  if (!data) return <div className="card"><p className="mut" style={{ margin: 0 }}>{tr('Loading...')}</p></div>

  const rows = data.batches.slice(-8).map((bt, i) => {
    const es = data.entries.filter(e => e.batch_id === bt.id)
    return { bt, es, s: stats(bt, es), color: COLORS[i % COLORS.length] }
  })
  const m = METRICS.find(x => x.id === metric)!
  const vals = rows.map(r => { const v = m.fn(r.s); return { r, v, missing: !!m.needsData && v === 0 } })
  const real = vals.filter(x => !x.missing)
  const best = real.length > 1 ? (m.better === 'low' ? Math.min : Math.max)(...real.map(x => x.v)) : null
  const max = Math.max(1e-9, ...real.map(x => Math.abs(x.v)))
  const lines: Line[] = rows.map(r => ({ name: r.bt.name, color: r.color, pts: weightPts(r.bt, r.es) })).filter(l => l.pts.length)
  const cell = (id: string, s: ReturnType<typeof stats>) => { const mt = METRICS.find(x => x.id === id)!; const v = mt.fn(s); return mt.needsData && v === 0 ? '–' : mt.fmt(v) }

  return (
    <>
      {rows.length < 2 && <div className="warn">{tr('Add a second batch to compare results.')}</div>}
      <div className="card">
        <h2 style={{ marginBottom: 10 }}>{tr('Compare batches')}</h2>
        <div className="chips" role="group" aria-label={tr('Pick a measure')}>
          {METRICS.map(x => <button key={x.id} className={x.id === metric ? 'on' : ''} onClick={() => setMetric(x.id)}>{tr(x.label)}</button>)}
        </div>
        {vals.map(({ r, v, missing }) => (
          <div className="cmp" key={r.bt.id}>
            <span title={r.bt.name}>{r.bt.name}</span>
            <div className="track">{!missing && <i className={v < 0 ? 'neg' : best !== null && v === best ? 'best' : ''} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />}</div>
            <b>{missing ? '–' : m.fmt(v)}</b>
          </div>
        ))}
        <small>{tr(m.better === 'low' ? 'Lower is better.' : 'Higher is better.')} {tr('The best result is shown in amber.')}</small>
      </div>
      <GrowthCard title={tr('Growth by batch')} lines={lines} />
      <div className="card">
        <h2 style={{ marginBottom: 8 }}>{tr('All results')}</h2>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>{tr('Batch')}</th><th>{tr('Chicks')}</th><th>{tr('Deaths %')}</th><th>{tr('Feed conversion')}</th><th>{tr('Cost per bird')}</th><th>{tr('Profit')}</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.bt.id}><td>{r.bt.name}</td><td>{r.bt.chicks}</td><td>{cell('mp', r.s)}</td><td>{cell('fcr', r.s)}</td><td>{cell('cpb', r.s)}</td><td>{cell('profit', r.s)}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
    </>
  )
}

function Tally({ b, es }: { b: Batch; es: Entry[] }) {
  const s = stats(b, es)
  const pct = s.slaughtered ? Math.min(100, (s.dressedSold / s.slaughtered) * 100) : 0
  return (
    <div className="card">
      <h2 style={{ marginBottom: 10 }}>{tr('Butchery tally')}</h2>
      <div className="stats" style={{ marginBottom: 10 }}>
        {([['Slaughtered', String(s.slaughtered)], ['Sold so far', String(s.sold)], ['Still at butchery', String(s.atButchery)], ['Money received', money(s.rev)]] as [string, string][])
          .map(([l, v]) => <div className="st" key={l}><small>{tr(l)}</small><b>{v}</b></div>)}
      </div>
      <div className="track" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      <small>{tr('{a} of {b} slaughtered birds sold', { a: s.dressedSold, b: s.slaughtered })}{s.avgBird ? ', ' + tr('average {amt} per bird', { amt: money(s.avgBird) }) : ''}</small>
    </div>
  )
}

function Section({ b, es, kind }: { b: Batch; es: Entry[]; kind: string }) {
  const c = SEC[kind]
  const { run, err, busy } = useAction()
  const online = useOnline()
  const rows = es.filter(e => e.kind === kind).sort((p, q) => q.date.localeCompare(p.date))
  const locked = !!b.closed_at
  const [open, setOpen] = useState(rows.length === 0 && !locked)
  const [editing, setEditing] = useState<Entry | null>(null)

  const startEdit = (e: Entry) => {
    setEditing(e); setOpen(true)
    setTimeout(() => document.getElementById('entry-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
  }
  const stopEdit = () => { setEditing(null); setOpen(false) }
  const dv = (x: Field) => {
    if (!editing) return x.t === 'date' ? today() : ''
    const v = editing[x.k]
    return typeof v === 'number' ? (v ? String(v) : '') : String(v ?? '')
  }
  const sel = (x: Field) => !editing ? undefined : x.t === 'sold' && !editing.label ? 'Live' : String(editing[x.k])

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const form = ev.currentTarget, f = new FormData(form)
    const vals: Record<string, string | number> = {}
    for (const x of c.f) vals[x.k] = x.t === 'number' ? Number(f.get(x.k)) : String(f.get(x.k) ?? '')
    if (!vals[c.req] || !vals.date) return toast(tr('Please fill in: {field}', { field: tr(c.f.find(x => x.k === c.req)!.l) }))
    const t = stats(b, editing ? es.filter(x => x.id !== editing.id) : es), n = Number(vals.qty) || 0
    if (kind === 'slaughter' && n > t.alive) return toast(tr('Only {n} birds are left on the farm.', { n: t.alive }))
    if (kind === 'sale') {
      const dressed = String(vals.label).startsWith('Dressed')
      if (dressed && n > t.atButchery) return toast(tr('Only {n} birds are at the butchery. Record the slaughter first.', { n: t.atButchery }))
      if (!dressed && n > t.alive) return toast(tr('Only {n} live birds are left on the farm.', { n: t.alive }))
    }
    run(async () => {
      if (editing) {
        const next = { date: editing.date, label: editing.label, qty: editing.qty, amount: editing.amount, note: editing.note, ...vals }
        if (editing.pending) updatePending(editing.id, next as Partial<NewEntry>)
        else await updateEntry({ data: { id: editing.id, ...next } as never })
        toast(tr('Updated'))
      } else {
        const r = await saveEntry({ batch_id: b.id, kind, ...vals } as NewEntry)
        toast(tr(r === 'saved' ? 'Saved' : QUEUED))
      }
      form.reset(); setEditing(null); setOpen(false)
    })
  }
  const del = (e: Entry) => {
    if (!confirm(tr('Delete this entry?'))) return
    if (e.pending) return removePending(e.id)
    run(async () => { await deleteEntry({ data: e.id }); toast(tr('Deleted')) })
  }
  const optionsFor = (x: Field) => x.t === 'phase' ? phasesOf(b) : x.t === 'cat' ? CATS : x.t === 'sold' ? SOLD_AS : VACC.map(v => v.name)

  return (
    <>
      {locked && <div className="warn">{tr('This batch is closed. Reopen it to add or change records.')}</div>}
      {kind === 'weight' && <GrowthCard title={tr('Growth')} lines={[{ name: tr('Your birds (kg)'), color: 'var(--g)', pts: weightPts(b, es) }]} hint={tr('Weigh about 20 birds once a week and enter the average. Days are along the bottom.')} />}
      {(kind === 'slaughter' || kind === 'sale') && <Tally b={b} es={es} />}
      {kind === 'vacc' && (
        <div className="card"><h2 style={{ marginBottom: 4 }}>{tr('Vaccination schedule')}</h2>
          <p className="mut">{tr('A common broiler programme. Confirm the doses and dates with your vet or vaccine supplier.')}</p>
          <VaccList b={b} es={es} all /></div>
      )}
      <div className="card" id="entry-form">
        <div className="sec-head">
          <h2>{tr(c.t)}{rows.length > 0 && <small style={{ fontWeight: 400 }}> ({rows.length})</small>}{editing && <> <span className="chip wait">{tr('Editing an entry')}</span></>}</h2>
          {!locked && <button className="btn primary sm" onClick={() => (open ? stopEdit() : setOpen(true))} aria-expanded={open}>{tr(open ? 'Close' : '+ Add')}</button>}
        </div>
        <div className={`collapse ${open ? 'open' : ''}`}><div>
          <form key={editing?.id ?? 'new'} onSubmit={submit} style={{ paddingBottom: 14 }}>
            <div className="grid">
              {c.f.map(x => (
                <label key={x.k}>{tr(x.l)}
                  {x.t === 'phase' || x.t === 'cat' || x.t === 'vacc' || x.t === 'sold'
                    ? <select name={x.k} defaultValue={sel(x)}>{optionsFor(x).map(o => <option key={o} value={o}>{tr(o)}</option>)}</select>
                    : <input name={x.k} type={x.t} defaultValue={dv(x)} inputMode={x.t === 'number' ? 'decimal' : undefined} step={x.t === 'number' ? 'any' : undefined} min={x.t === 'number' ? 0 : undefined} />}
                </label>
              ))}
            </div>
            {err && <p className="err">{tr(err)}</p>}
            <div className={editing ? 'grid' : ''} style={editing ? { marginBottom: 0 } : undefined}>
              {editing && <button type="button" className="btn" onClick={stopEdit}>{tr('Cancel edit')}</button>}
              <button className="btn primary block" disabled={busy}>{busy ? tr('Saving...') : tr(editing ? 'Save changes' : 'Save entry')}</button>
            </div>
          </form>
        </div></div>
        {rows.length === 0 && !open && !locked && <div className="empty">{tr('Nothing recorded yet. Tap + Add to start.')}</div>}
        {rows.map(e => {
          const [t, sub, amt] = c.row(e)
          return (
            <div className="row" key={e.id}>
              <div><b>{t}</b><small>{e.date}{sub ? `, ${sub}` : ''}{e.by ? `, ${tr('added by {name}', { name: e.by })}` : ''}</small></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {e.pending && <span className="chip wait">{tr('Waiting to upload')}</span>}
                <span className="amt">{amt}</span>
                {!locked && <button className="link edit" disabled={!online && !e.pending} onClick={() => startEdit(e)}>{tr('Edit')}</button>}
                {!locked && <button className="link" disabled={!online && !e.pending} onClick={() => del(e)}>{tr('Delete')}</button>}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function ChangePassword() {
  const { run, err, busy } = useAction()
  const [open, setOpen] = useState(false)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), form = e.currentTarget
    run(async () => { await changePassword({ data: { current: String(f.get('current')), next: String(f.get('next')) } }); toast(tr('Password changed')); form.reset(); setOpen(false) })
  }
  return (
    <div className="card">
      <div className="sec-head" style={{ marginBottom: open ? 10 : 0 }}>
        <h2>{tr('Change password')}</h2>
        <button className="btn sm" onClick={() => setOpen(o => !o)} aria-expanded={open}>{tr(open ? 'Close' : 'Edit')}</button>
      </div>
      <div className={`collapse ${open ? 'open' : ''}`}><div>
        <form onSubmit={submit}>
          <div className="grid">
            <label>{tr('Current password')}<input name="current" type="password" required autoComplete="current-password" /></label>
            <label>{tr('New password')}<input name="next" type="password" required minLength={8} autoComplete="new-password" /></label>
          </div>
          <small>{tr('At least 8 characters')}. {tr('Changing it signs you out on other phones.')}</small>
          {err && <p className="err" style={{ marginTop: 8 }}>{tr(err)}</p>}
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy}>{tr('Save changes')}</button>
        </form>
      </div></div>
    </div>
  )
}

function AdminAccounts() {
  type Row = { id: string; name: string; ident: string; created: string; n: number }
  const [rows, setRows] = useState<Row[] | null>(null)
  const [temp, setTemp] = useState<{ name: string; pw: string } | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { listAccounts().then(setRows).catch(e => setErr((e as Error).message)) }, [])
  const reset = async (r: Row) => {
    if (!confirm(tr('Reset the password for {name}?', { name: r.name }))) return
    setErr('')
    try { setTemp({ name: r.name, pw: (await resetPassword({ data: r.id })).temp }) } catch (e) { setErr((e as Error).message) }
  }
  return (
    <div className="card">
      <h2 style={{ marginBottom: 4 }}>{tr('Accounts')}{rows && <small style={{ fontWeight: 400 }}> ({rows.length})</small>}</h2>
      <p className="mut">{tr('Only you can see this list. Use it to help someone who forgot their password.')}</p>
      {temp && <div className="warn">{tr('Temporary password for {name}: {pw}. Tell them, and ask them to change it from More.', { name: temp.name, pw: temp.pw })}</div>}
      {err && <p className="err">{tr(err)}</p>}
      {!rows && !err && <p className="mut">{tr('Loading...')}</p>}
      {rows?.map(r => (
        <div className="row" key={r.id}>
          <div><b>{r.name}</b><small>{r.ident}, {tr('Joined {date}', { date: r.created })}, {tr('{n} batches', { n: r.n })}</small></div>
          <button className="btn sm" onClick={() => reset(r)}>{tr('Reset password')}</button>
        </div>
      ))}
    </div>
  )
}

function More({ user, b, es }: { user: User; b: Batch | null; es: Entry[] }) {
  const { run, err } = useAction()
  const router = useRouter()
  const waiting = parsePending(useSyncExternalStore(subscribe, pendingRaw, () => '[]')).length
  const signOut = () => {
    if (waiting && !confirm(tr('You have {n} entries waiting to upload. Signing out deletes them. Sign out anyway?', { n: waiting }))) return
    run(async () => { await logout(); clearLocal() })
  }
  return (
    <>
      <div className="card">
        <p>{tr('Signed in as {name}', { name: user.name })}</p>
        <button className="btn sm" onClick={signOut}>{tr('Sign out')}</button>
      </div>
      <ChangePassword />
      <div className="card">
        <h2 style={{ marginBottom: 10 }}>{tr('Language')}</h2>
        <LangToggle />
      </div>
      <OfflineStatus />
      <div className="card">
        <h2 style={{ marginBottom: 8 }}>{tr('Vaccination alerts')}</h2>
        <p className="mut">{tr('Get a phone alert each morning when a vaccination is due, even when the app is closed.')}</p>
        <AlertsButton />
      </div>
      {b && <EditBatch b={b} />}
      {b && (
        <div className="card">
          <h2 style={{ marginBottom: 10 }}>{tr('Download {name}', { name: b.name })}</h2>
          <div className="grid" style={{ marginBottom: 0 }}>
            <button className="btn primary" onClick={() => toExcel(b, es)}>Excel</button>
            <button className="btn primary" onClick={() => toPdf(b, es)}>{tr('PDF report')}</button>
          </div>
        </div>
      )}
      {err && <p className="err">{tr(err)}</p>}
      {b && (
        <div className="card">
          <button className="btn danger" onClick={() => confirm(tr('Delete this batch and all its records?')) && run(async () => { await deleteBatch({ data: b.id }); router.navigate({ to: '/', search: { tab: 'home' } }) })}>{tr('Delete this batch')}</button>
        </div>
      )}
      {user.admin && <AdminAccounts />}
    </>
  )
}
