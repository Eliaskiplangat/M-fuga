import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { createBatch, deleteBatch, deleteEntry, getBatch, listBatches, login, logout, me } from '../api'
import { CATS, GUIDE, SEC, SOLD_AS, VACC, ageDays, money, phasesOf, reminders, stats, type Batch, type Entry } from '../lib/calc'
import { toExcel, toPdf } from '../lib/export'
import { isOffline, parsePending, pendingRaw, readCache, removePending, saveCache, saveEntry, subscribe, syncPending, type NewEntry } from '../lib/offline'

const GROUPS: { id: string; label: string; subs: [string, string][] }[] = [
  { id: 'home', label: 'Home', subs: [] },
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
const today = () => new Date().toISOString().slice(0, 10)
const toast = (m: string) => window.dispatchEvent(new CustomEvent('toast', { detail: m }))
const QUEUED = 'Saved on this phone. It will upload when you are back online.'

type Loaded = { user: string | null; batches: Batch[]; data: { batch: Batch | null; entries: Entry[] } | null; offline: boolean }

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
    tab: typeof s.tab === 'string' ? s.tab : 'home',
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
    try { await fn(); await router.invalidate() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return { run, err, busy }
}
const useOnline = () => useSyncExternalStore(
  cb => { addEventListener('online', cb); addEventListener('offline', cb); return () => { removeEventListener('online', cb); removeEventListener('offline', cb) } },
  () => navigator.onLine, () => true)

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

function App() {
  const d = Route.useLoaderData()
  const { tab, sub } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const online = useOnline()
  const praw = useSyncExternalStore(subscribe, pendingRaw, () => '[]')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  useEffect(() => {
    const go = () => syncPending().then(n => { if (n) { toast(`Uploaded ${n} saved ${n === 1 ? 'entry' : 'entries'}`); router.invalidate() } })
    go(); addEventListener('online', go)
    return () => removeEventListener('online', go)
  }, [router])

  if (!d.user) return <Login />
  const user = d.user
  const batch = d.data?.batch ?? null
  const pend = parsePending(praw).filter(p => p.batch_id === batch?.id).map(p => ({
    id: p.id, batch_id: p.batch_id, kind: p.kind, date: p.date, label: p.label ?? '', qty: p.qty ?? 0,
    amount: p.amount ?? 0, note: p.note ?? '', by: user, pending: true })) as Entry[]
  const entries = [...pend, ...(d.data?.entries ?? [])]
  const group = GROUPS.find(g => g.id === tab) ?? GROUPS[0]
  const kind = group.subs.find(s => s[0] === sub)?.[0] ?? group.subs[0]?.[0]
  const go = (id: string) => { navigate({ search: p => ({ ...p, tab: id, sub: undefined }) }); scrollTo(0, 0) }

  return (
    <div className="app">
      <nav className="nav" aria-label="Main">
        <div className="brand">Broiler Farm</div>
        {GROUPS.map(g => (
          <button key={g.id} className={g.id === group.id ? 'on' : ''} onClick={() => go(g.id)} aria-current={g.id === group.id ? 'page' : undefined}>
            <Icon n={g.id} /><span>{g.label}</span>
          </button>
        ))}
      </nav>
      <div>
        <header className="top">
          <select aria-label="Choose batch" value={batch?.id ?? ''} onChange={e => navigate({ search: p => ({ ...p, b: e.target.value }) })}>
            {d.batches.length === 0 && <option value="">No batch yet</option>}
            {d.batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <button className="btn sm" onClick={() => setAdding(true)}>+ Batch</button>
        </header>
        {(!online || d.offline) && (
          <div className="banner" role="status">
            You are offline. New entries are saved on this phone and uploaded when you reconnect.
            {pend.length > 0 && ` Waiting to upload: ${pend.length}.`}
          </div>
        )}
        <main>
          {(adding || !batch) && group.id !== 'more' && (
            <NewBatch first={!batch} onDone={id => { setAdding(false); navigate({ search: { b: id, tab: 'home' } }) }} onCancel={() => setAdding(false)} />
          )}
          {batch && group.id === 'home' && <Home b={batch} es={entries} />}
          {batch && group.subs.length > 1 && (
            <div className="seg" role="tablist">
              {group.subs.map(([k, l]) => (
                <button key={k} role="tab" aria-selected={k === kind} className={k === kind ? 'on' : ''} onClick={() => navigate({ search: p => ({ ...p, sub: k }) })}>{l}</button>
              ))}
            </div>
          )}
          {batch && kind && <Section key={kind + batch.id} b={batch} es={entries} kind={kind} />}
          {group.id === 'more' && <More user={user} b={batch} es={entries} />}
        </main>
      </div>
      <Toast />
    </div>
  )
}

function Login() {
  const { run, err, busy } = useAction()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run(() => login({ data: { name: String(f.get('name')), code: String(f.get('code')) } }))
  }
  return (
    <div className="login"><form className="card" onSubmit={submit}>
      <h1>Broiler Farm</h1>
      <p className="mut">Sign in with your name and the farm access code.</p>
      <label>Your name<input name="name" required autoComplete="name" /></label>
      <label style={{ marginTop: 10 }}>Access code<input name="code" type="password" required /></label>
      {err && <p className="err" style={{ marginTop: 10 }}>{err}</p>}
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy}>Sign in</button>
    </form></div>
  )
}

function NewBatch({ first, onDone, onCancel }: { first: boolean; onDone: (id: string) => void; onCancel: () => void }) {
  const { run, err, busy } = useAction()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run(async () => {
      const id = await createBatch({ data: {
        name: String(f.get('name')), date: String(f.get('date')), chicks: Number(f.get('chicks')), price: Number(f.get('price')),
        phases: Number(f.get('phases')), bag_kg: Number(f.get('bag')) } })
      toast('Batch created'); onDone(id)
    })
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2 style={{ marginBottom: 12 }}>{first ? 'Add your first batch' : 'New batch'}</h2>
      <div className="grid">
        <label>Batch name<input name="name" defaultValue="Batch 1" /></label>
        <label>Date chicks arrived<input name="date" type="date" defaultValue={today()} required /></label>
        <label>Number of chicks<input name="chicks" type="number" inputMode="numeric" min="1" required /></label>
        <label>Price per chick<input name="price" type="number" inputMode="decimal" min="0" step="any" /></label>
        <label>Feeding programme
          <select name="phases"><option value="3">Three-phase</option><option value="2">Two-phase</option></select></label>
        <label>Feed bag size (kg)<input name="bag" type="number" inputMode="decimal" min="1" step="any" defaultValue="50" /></label>
      </div>
      {err && <p className="err">{err}</p>}
      <div className="grid" style={{ marginBottom: 0 }}>
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={busy}>Save batch</button>
      </div>
    </form>
  )
}

function AlertsButton() {
  const [perm, setPerm] = useState('unsupported')
  useEffect(() => { if ('Notification' in window) setPerm(Notification.permission) }, [])
  if (perm === 'granted') return <span className="chip">Phone alerts on</span>
  if (perm === 'denied') return <small>Alerts are blocked in your browser settings.</small>
  if (perm === 'default') return <button className="btn sm" onClick={async () => setPerm(await Notification.requestPermission())}>Turn on phone alerts</button>
  return null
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
  if (!items.length) return <p className="mut">Nothing due in the next 3 days.</p>
  const text = (i: (typeof items)[number]) => i.st === 'done' ? `Given ${i.rec!.date}` : i.st === 'overdue' ? `${-i.diff} ${-i.diff === 1 ? 'day' : 'days'} overdue`
    : i.st === 'today' ? 'Due today' : i.st === 'soon' ? `Due in ${i.diff} ${i.diff === 1 ? 'day' : 'days'}` : `In ${i.diff} days`
  const mark = (name: string) => run(async () => {
    const r = await saveEntry({ batch_id: b.id, kind: 'vacc', date: today(), label: name })
    toast(r === 'saved' ? 'Marked as given' : QUEUED)
  })
  return <div>{items.map(i => (
    <div className={`vrow ${i.st}`} key={i.name}>
      <div><b>{i.name}</b><small>Day {i.day}, {text(i)}</small></div>
      {i.st === 'done' ? <span className="chip">Done</span> : <button className="btn sm" disabled={busy} onClick={() => mark(i.name)}>Mark given</button>}
    </div>))}</div>
}

function Home({ b, es }: { b: Batch; es: Entry[] }) {
  const s = stats(b, es), rem = reminders(b, es)
  const navigate = Route.useNavigate()
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    rem.filter(x => x.status !== 'soon').forEach(x => {
      const key = `bfm.n.${b.id}.${x.name}.${today()}`
      try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1') } catch { /* ignore */ }
      navigator.serviceWorker?.ready.then(r => r.showNotification('Vaccination due', { body: `${x.name} for ${b.name}`, icon: '/icon-192.png' }))
    })
  }, [b.id, rem.length])
  const bar = (l: string, v: number) => (
    <div className="bar"><span>{l}</span><div className="track"><i style={{ width: `${s.tot ? (v / s.tot) * 100 : 0}%` }} /></div><b>{money(v)}</b></div>
  )
  const cells: [string, string, string, string?][] = [
    ['On the farm', String(s.alive), `of ${b.chicks} chicks`],
    ['At butchery', String(s.atButchery), `${s.slaughtered} slaughtered`],
    ['Deaths', `${s.dead}`, `${s.mp.toFixed(1)}% of chicks`],
    ['Average weight', s.avgW ? `${s.avgW.toFixed(2)} kg` : 'none yet', 'from latest weighing'],
    ['Feed conversion', s.fcr ? s.fcr.toFixed(2) : 'none yet', 'feed per kg gained, lower is better'],
    ['Feed used', `${s.bags} bags`, `${Math.round(s.feedKg)} kg`],
    ['Total cost', money(s.tot), `${money(s.cpb)} per bird`],
    ['Money in', money(s.rev), `${s.sold} birds sold`],
    ['Average per bird', s.avgBird ? money(s.avgBird) : 'none yet', 'money in / birds sold'],
    [s.profit >= 0 ? 'Profit' : 'Loss', money(Math.abs(s.profit)), 'sales minus costs', s.profit >= 0 ? 'pos' : 'neg'],
  ]
  return (
    <>
      <div className="hello"><h1>{b.name}</h1><small>Day {ageDays(b)}, started {b.date}, {b.phases}-phase feeding</small></div>
      <div className="stats">{cells.map(([l, v, h, c]) => <div className="st" key={l}><small>{l}</small><b className={c}>{v}</b><i>{h}</i></div>)}</div>
      {s.mp > 5 && <div className="warn">Deaths are above 5% of chicks. Check brooding temperature, water and ventilation, and talk to a vet.</div>}
      <div className="two">
        {s.alive > 0 && (
          <div className="card">
            <div className="sec-head"><h2>Vaccinations due</h2><AlertsButton /></div>
            <VaccList b={b} es={es} />
            <button className="btn sm" onClick={() => navigate({ search: p => ({ ...p, tab: 'health', sub: 'vacc' }) })}>See full schedule</button>
          </div>
        )}
        <div className="card">
          <h2 style={{ marginBottom: 6 }}>Where the money went</h2>
          {bar('Chicks', s.chickC)}{bar('Feed', s.feedC)}{bar('Medicine', s.medC)}{bar('Other', s.othC)}
        </div>
      </div>
    </>
  )
}

function WeightChart({ b, es }: { b: Batch; es: Entry[] }) {
  const pts = es.filter(e => e.kind === 'weight')
    .map(e => [Math.max(0, Math.round((new Date(e.date).getTime() - new Date(b.date).getTime()) / 864e5)), e.qty] as [number, number])
    .sort((p, q) => p[0] - q[0])
  const maxD = Math.max(42, ...pts.map(p => p[0])), maxW = Math.max(3, ...pts.map(p => p[1]))
  const W = 340, H = 180, L = 32, R = 8, T = 8, Bm = 24
  const x = (d: number) => L + (d / maxD) * (W - L - R), y = (w: number) => H - Bm - (w / maxW) * (H - T - Bm)
  const path = (a: [number, number][]) => a.map(([d, w], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(w).toFixed(1)}`).join('')
  return (
    <div className="card">
      <h2 style={{ marginBottom: 8 }}>Growth</h2>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Average weight by day compared with a typical growth guide">
        {[0, 1, 2, 3].filter(g => g <= maxW).map(g => <g key={g}><line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--line)" /><text x={L - 6} y={y(g) + 3} textAnchor="end">{g}</text></g>)}
        {Array.from({ length: Math.floor(maxD / 7) + 1 }, (_, i) => i * 7).map(d => <text key={d} x={x(d)} y={H - 8} textAnchor="middle">{d}</text>)}
        <path d={path(GUIDE)} fill="none" stroke="var(--mut)" strokeWidth="2" strokeDasharray="5 4" />
        {pts.length > 0 && <path d={path(pts)} fill="none" stroke="var(--g)" strokeWidth="3" strokeLinejoin="round" />}
        {pts.map(([d, w], i) => <circle key={i} cx={x(d)} cy={y(w)} r="4" fill="var(--g)"><title>{`Day ${d}: ${w} kg`}</title></circle>)}
      </svg>
      <div className="legend"><span>Your birds (kg)</span><span className="g">Typical guide, check your breed chart</span></div>
      <small>Weigh about 20 birds once a week and enter the average. Days are along the bottom.</small>
    </div>
  )
}

function Tally({ b, es }: { b: Batch; es: Entry[] }) {
  const s = stats(b, es)
  const pct = s.slaughtered ? Math.min(100, (s.dressedSold / s.slaughtered) * 100) : 0
  return (
    <div className="card">
      <h2 style={{ marginBottom: 10 }}>Butchery tally</h2>
      <div className="stats" style={{ marginBottom: 10 }}>
        {([['Slaughtered', String(s.slaughtered)], ['Sold so far', String(s.sold)], ['Still at butchery', String(s.atButchery)], ['Money received', money(s.rev)]] as [string, string][])
          .map(([l, v]) => <div className="st" key={l}><small>{l}</small><b>{v}</b></div>)}
      </div>
      <div className="track" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      <small>{s.dressedSold} of {s.slaughtered} slaughtered birds sold{s.avgBird ? `, average ${money(s.avgBird)} per bird` : ''}</small>
    </div>
  )
}

function Section({ b, es, kind }: { b: Batch; es: Entry[]; kind: string }) {
  const c = SEC[kind]
  const { run, err, busy } = useAction()
  const online = useOnline()
  const rows = es.filter(e => e.kind === kind).sort((p, q) => q.date.localeCompare(p.date))
  const [open, setOpen] = useState(rows.length === 0)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    const d: Record<string, string | number> = { batch_id: b.id, kind }
    for (const x of c.f) d[x.k] = x.t === 'number' ? Number(f.get(x.k)) : String(f.get(x.k) ?? '')
    if (!d[c.req] || !d.date) return toast(`Please fill in: ${c.f.find(x => x.k === c.req)!.l}`)
    const t = stats(b, es), n = Number(d.qty) || 0
    if (kind === 'slaughter' && n > t.alive) return toast(`Only ${t.alive} birds are left on the farm.`)
    if (kind === 'sale') {
      const dressed = String(d.label).startsWith('Dressed')
      if (dressed && n > t.atButchery) return toast(`Only ${t.atButchery} birds are at the butchery. Record the slaughter first.`)
      if (!dressed && n > t.alive) return toast(`Only ${t.alive} live birds are left on the farm.`)
    }
    run(async () => {
      const r = await saveEntry(d as NewEntry)
      form.reset(); setOpen(false); toast(r === 'saved' ? 'Saved' : QUEUED)
    })
  }
  const del = (e: Entry) => {
    if (!confirm('Delete this entry?')) return
    if (e.pending) return removePending(e.id)
    run(async () => { await deleteEntry({ data: e.id }); toast('Deleted') })
  }
  return (
    <>
      {kind === 'weight' && <WeightChart b={b} es={es} />}
      {(kind === 'slaughter' || kind === 'sale') && <Tally b={b} es={es} />}
      {kind === 'vacc' && (
        <div className="card"><h2 style={{ marginBottom: 4 }}>Vaccination schedule</h2>
          <p className="mut">A common broiler programme. Confirm the doses and dates with your vet or vaccine supplier.</p>
          <VaccList b={b} es={es} all /></div>
      )}
      <div className="card">
        <div className="sec-head">
          <h2>{c.t}{rows.length > 0 && <small style={{ fontWeight: 400 }}> ({rows.length})</small>}</h2>
          <button className="btn primary sm" onClick={() => setOpen(o => !o)} aria-expanded={open}>{open ? 'Close' : '+ Add'}</button>
        </div>
        <div className={`collapse ${open ? 'open' : ''}`}><div>
          <form onSubmit={submit} style={{ paddingBottom: 14 }}>
            <div className="grid">
              {c.f.map(x => (
                <label key={x.k}>{x.l}
                  {x.t === 'phase' || x.t === 'cat' || x.t === 'vacc' || x.t === 'sold'
                    ? <select name={x.k}>{(x.t === 'phase' ? phasesOf(b) : x.t === 'cat' ? CATS : x.t === 'sold' ? SOLD_AS : VACC.map(v => v.name)).map(o => <option key={o}>{o}</option>)}</select>
                    : <input name={x.k} type={x.t} defaultValue={x.t === 'date' ? today() : ''} inputMode={x.t === 'number' ? 'decimal' : undefined} step={x.t === 'number' ? 'any' : undefined} min={x.t === 'number' ? 0 : undefined} />}
                </label>
              ))}
            </div>
            {err && <p className="err">{err}</p>}
            <button className="btn primary block" disabled={busy}>{busy ? 'Saving...' : 'Save entry'}</button>
          </form>
        </div></div>
        {rows.length === 0 && !open && <div className="empty">Nothing recorded yet. Tap + Add to start.</div>}
        {rows.map(e => {
          const [t, sub, amt] = c.row(e)
          return (
            <div className="row" key={e.id}>
              <div><b>{t}</b><small>{e.date}{sub ? `, ${sub}` : ''}{e.by ? `, added by ${e.by}` : ''}</small></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {e.pending && <span className="chip wait">Waiting to upload</span>}
                <span className="amt">{amt}</span>
                <button className="link" disabled={!online && !e.pending} onClick={() => del(e)} aria-label="Delete entry">Delete</button>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function More({ user, b, es }: { user: string; b: Batch | null; es: Entry[] }) {
  const { run, err } = useAction()
  const router = useRouter()
  return (
    <>
      <div className="card">
        <p>Signed in as <b>{user}</b></p>
        <button className="btn sm" onClick={() => run(() => logout())}>Sign out</button>
      </div>
      <div className="card">
        <h2 style={{ marginBottom: 8 }}>Vaccination alerts</h2>
        <p className="mut">Get a phone alert when a vaccination is due. Alerts appear when you open the app.</p>
        <AlertsButton />
      </div>
      {b && (
        <div className="card">
          <h2 style={{ marginBottom: 10 }}>Download {b.name}</h2>
          <div className="grid" style={{ marginBottom: 0 }}>
            <button className="btn primary" onClick={() => toExcel(b, es)}>Excel</button>
            <button className="btn primary" onClick={() => toPdf(b, es)}>PDF report</button>
          </div>
        </div>
      )}
      {err && <p className="err">{err}</p>}
      {b && (
        <div className="card">
          <button className="btn danger" onClick={() => confirm('Delete this batch and all its records?') && run(async () => { await deleteBatch({ data: b.id }); router.navigate({ to: '/', search: { tab: 'home' } }) })}>Delete this batch</button>
        </div>
      )}
    </>
  )
}
