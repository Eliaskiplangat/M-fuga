import { useState, type FormEvent } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { addEntry, createBatch, deleteBatch, deleteEntry, getBatch, listBatches, login, logout, me } from '../api'
import { CATS, SEC, ageDays, money, phasesOf, stats, type Batch, type Entry } from '../lib/calc'
import { toExcel, toPdf } from '../lib/export'

const TABS: [string, string][] = [['home', 'Home'], ['feed', 'Feed'], ['mort', 'Deaths'], ['med', 'Meds'], ['cost', 'Costs'], ['sale', 'Sales'], ['more', 'More']]
const today = () => new Date().toISOString().slice(0, 10)

export const Route = createFileRoute('/')({
  validateSearch: (s: Record<string, unknown>) => ({
    b: typeof s.b === 'string' ? s.b : undefined,
    tab: typeof s.tab === 'string' ? s.tab : 'home',
  }),
  loaderDeps: ({ search }) => ({ b: search.b }),
  loader: async ({ deps }) => {
    const user = await me()
    if (!user) return { user: null, batches: [] as Batch[], data: null }
    const batches = await listBatches()
    const id = deps.b && batches.some(x => x.id === deps.b) ? deps.b : batches[0]?.id
    const data = id ? await getBatch({ data: id }) : null
    return { user, batches, data }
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

function App() {
  const { user, batches, data } = Route.useLoaderData()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [adding, setAdding] = useState(false)
  if (!user) return <Login />
  const batch = data?.batch ?? null
  const entries = data?.entries ?? []
  const go = (t: string) => { navigate({ search: p => ({ ...p, tab: t }) }); scrollTo(0, 0) }

  return (
    <>
      <header>
        <select aria-label="Choose batch" value={batch?.id ?? ''} onChange={e => navigate({ search: p => ({ ...p, b: e.target.value }) })}>
          {batches.length === 0 && <option value="">No batch yet</option>}
          {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button onClick={() => setAdding(true)}>+ Batch</button>
      </header>
      <main>
        {(adding || !batch) && tab !== 'more' && <NewBatch first={!batch} onDone={id => { setAdding(false); navigate({ search: { b: id, tab: 'home' } }) }} onCancel={() => setAdding(false)} />}
        {batch && tab === 'home' && <Home b={batch} es={entries} />}
        {batch && SEC[tab] && <Section key={tab + batch.id} b={batch} es={entries} kind={tab} />}
        {tab === 'more' && <More user={user} b={batch} es={entries} />}
      </main>
      <nav>{TABS.map(([k, l]) => <button key={k} className={k === tab ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}</nav>
    </>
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
    <main><form className="card" onSubmit={submit}>
      <h2>Broiler Farm Manager</h2>
      <p className="mut">Enter your name and the farm access code.</p>
      <label>Your name<input name="name" required autoComplete="name" /></label>
      <label style={{ marginTop: 10 }}>Access code<input name="code" type="password" required /></label>
      {err && <p className="err">{err}</p>}
      <button className="pri" style={{ marginTop: 14 }} disabled={busy}>Sign in</button>
    </form></main>
  )
}

function NewBatch({ first, onDone, onCancel }: { first: boolean; onDone: (id: string) => void; onCancel: () => void }) {
  const { run, err, busy } = useAction()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    run(async () => {
      const id = await createBatch({ data: {
        name: String(f.get('name')), date: String(f.get('date')), chicks: Number(f.get('chicks')),
        price: Number(f.get('price')), phases: Number(f.get('phases')) } })
      onDone(id)
    })
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{first ? 'Add your first batch' : 'New batch'}</h2>
      <div className="grid">
        <label>Batch name<input name="name" defaultValue="Batch 1" /></label>
        <label>Date chicks arrived<input name="date" type="date" defaultValue={today()} required /></label>
        <label>Number of chicks<input name="chicks" type="number" inputMode="numeric" min="1" required /></label>
        <label>Price per chick<input name="price" type="number" inputMode="decimal" min="0" step="any" /></label>
      </div>
      <label>Feeding programme
        <select name="phases"><option value="3">Three-phase (starter, grower, finisher)</option><option value="2">Two-phase (starter, finisher)</option></select>
      </label>
      {err && <p className="err">{err}</p>}
      <div className="grid" style={{ marginTop: 14 }}>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button className="pri" disabled={busy}>Save batch</button>
      </div>
    </form>
  )
}

function Home({ b, es }: { b: Batch; es: Entry[] }) {
  const s = stats(b, es)
  const bar = (l: string, v: number) => (
    <div className="bar"><span>{l}</span><i style={{ width: `${s.tot ? (v / s.tot) * 100 : 0}%` }} /><b>{money(v)}</b></div>
  )
  const cells: [string, React.ReactNode][] = [
    ['Age', `${ageDays(b)} days`], ['Chicks in', b.chicks], ['Alive now', s.alive],
    ['Mortality', `${s.dead} (${s.mp.toFixed(1)}%)`], ['Feed bags', s.bags], ['Total cost', money(s.tot)],
    ['Revenue', money(s.rev)],
    [s.profit >= 0 ? 'Profit' : 'Loss', <span className={s.profit >= 0 ? 'pos' : 'neg'}>{money(Math.abs(s.profit))}</span>],
  ]
  return (
    <>
      <div className="stats">{cells.map(([l, v]) => <div className="st" key={l}><small>{l}</small><b>{v}</b></div>)}</div>
      {s.mp > 5 && <div className="warn">Mortality is above 5%. Check brooding temperature, water and ventilation, and talk to a vet.</div>}
      <div className="card"><h2>Where the money went</h2>{bar('Chicks', s.chickC)}{bar('Feed', s.feedC)}{bar('Medication', s.medC)}{bar('Other', s.othC)}</div>
      <div className="card"><p style={{ margin: 0 }}>Cost per surviving bird: <b>{money(s.cpb)}</b></p>
        <small>{b.phases}-phase feeding. Arrived {b.date}. Chicks bought at {money(b.price)} each.</small></div>
    </>
  )
}

function Section({ b, es, kind }: { b: Batch; es: Entry[]; kind: string }) {
  const c = SEC[kind]
  const { run, err, busy } = useAction()
  const rows = es.filter(e => e.kind === kind)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    const d: Record<string, string | number> = { batch_id: b.id, kind }
    for (const x of c.f) d[x.k] = x.t === 'number' ? Number(f.get(x.k)) : String(f.get(x.k) ?? '')
    if (!d[c.req]) return alert(`Please fill in: ${c.f.find(x => x.k === c.req)!.l}`)
    run(async () => { await addEntry({ data: d as any }); form.reset() })
  }
  return (
    <>
      <form className="card" onSubmit={submit}>
        <h2>Record {c.t.toLowerCase()}</h2>
        <div className="grid">
          {c.f.map(x => (
            <label key={x.k}>{x.l}
              {x.t === 'phase' || x.t === 'cat'
                ? <select name={x.k}>{(x.t === 'phase' ? phasesOf(b) : CATS).map(o => <option key={o}>{o}</option>)}</select>
                : <input name={x.k} type={x.t} defaultValue={x.t === 'date' ? today() : ''} inputMode={x.t === 'number' ? 'decimal' : undefined} step={x.t === 'number' ? 'any' : undefined} min={x.t === 'number' ? 0 : undefined} />}
            </label>
          ))}
        </div>
        {err && <p className="err">{err}</p>}
        <button className="pri" disabled={busy}>Save entry</button>
      </form>
      <div className="card">
        {rows.length === 0 && <p className="mut">Nothing recorded yet. Add the first entry above.</p>}
        {rows.map(e => {
          const [t, sub, amt] = c.row(e)
          return (
            <div className="row" key={e.id}>
              <div><b>{t}</b><small>{e.date}{sub ? `, ${sub}` : ''}{e.by ? ` (by ${e.by})` : ''}</small></div>
              <div>{amt}<button className="x" onClick={() => confirm('Delete this entry?') && run(() => deleteEntry({ data: e.id }))}>Delete</button></div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function More({ user, b, es }: { user: string; b: Batch | null; es: Entry[] }) {
  const { run } = useAction()
  const router = useRouter()
  return (
    <>
      <div className="card"><p style={{ margin: 0 }}>Signed in as <b>{user}</b></p>
        <button style={{ marginTop: 10 }} onClick={() => run(() => logout())}>Sign out</button></div>
      {b && <div className="card"><h2>Export {b.name}</h2>
        <div className="btns"><button className="pri" onClick={() => toExcel(b, es)}>Download Excel</button>
          <button className="pri" onClick={() => toPdf(b, es)}>Download PDF report</button></div></div>}
      {b && <div className="card"><button className="dng" onClick={() => confirm('Delete this batch and all its records?') && run(async () => { await deleteBatch({ data: b.id }); router.navigate({ to: '/', search: { tab: 'home' } }) })}>Delete this batch</button></div>}
    </>
  )
}
