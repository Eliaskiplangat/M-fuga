import { createServerFn } from '@tanstack/react-start'
import { db } from './server/db.server'
import { codeOk, currentUser, endSession, requireUser, startSession } from './server/auth.server'
import { KINDS, type Batch, type Entry } from './lib/calc'

const uid = () => crypto.randomUUID()
async function assertOpen(batchId: string) {
  const r = await (await db()).execute({ sql: 'SELECT closed_at FROM batches WHERE id=?', args: [batchId] })
  if (r.rows[0]?.closed_at) throw new Error('This batch is closed.')
}
async function assertEntryOpen(entryId: string) {
  const r = await (await db()).execute({ sql: 'SELECT batch_id FROM entries WHERE id=?', args: [entryId] })
  if (r.rows[0]?.batch_id) await assertOpen(String(r.rows[0].batch_id))
}
const plain = <T,>(rows: unknown[]) => rows.map(r => ({ ...(r as object) })) as T[]

export const me = createServerFn({ method: 'GET' }).handler(async () => currentUser())

export const login = createServerFn({ method: 'POST' })
  .validator((d: { name: string; code: string }) => d)
  .handler(async ({ data }) => {
    const name = data.name.trim().slice(0, 40)
    if (!name) throw new Error('Enter your name.')
    if (!codeOk(data.code)) throw new Error('Wrong access code.')
    startSession(name)
    return name
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => { endSession() })

export const listBatches = createServerFn({ method: 'GET' }).handler(async () => {
  requireUser()
  const r = await (await db()).execute('SELECT * FROM batches ORDER BY date DESC')
  return plain<Batch>(r.rows)
})

export const getBatch = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    requireUser()
    const c = await db()
    const b = await c.execute({ sql: 'SELECT * FROM batches WHERE id=?', args: [id] })
    const e = await c.execute({ sql: 'SELECT * FROM entries WHERE batch_id=? ORDER BY date DESC', args: [id] })
    return { batch: plain<Batch>(b.rows)[0] ?? null, entries: plain<Entry>(e.rows) }
  })

export const createBatch = createServerFn({ method: 'POST' })
  .validator((d: { name: string; date: string; chicks: number; price: number; phases: number; bag_kg: number }) => d)
  .handler(async ({ data }) => {
    requireUser()
    if (!(data.chicks > 0)) throw new Error('Enter the number of chicks.')
    const id = uid()
    await (await db()).execute({
      sql: 'INSERT INTO batches(id,name,date,chicks,price,phases,bag_kg) VALUES(?,?,?,?,?,?,?)',
      args: [id, data.name || 'Batch', data.date, data.chicks, data.price || 0, data.phases === 2 ? 2 : 3, data.bag_kg > 0 ? data.bag_kg : 50],
    })
    return id
  })

export const deleteBatch = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    requireUser()
    const c = await db()
    await c.batch([
      { sql: 'DELETE FROM entries WHERE batch_id=?', args: [id] },
      { sql: 'DELETE FROM batches WHERE id=?', args: [id] },
    ])
  })

export const addEntry = createServerFn({ method: 'POST' })
  .validator((d: { batch_id: string; kind: string; date: string; label?: string; qty?: number; amount?: number; note?: string }) => d)
  .handler(async ({ data: d }) => {
    const user = requireUser()
    if (!(KINDS as readonly string[]).includes(d.kind)) throw new Error('Unknown record type.')
    await assertOpen(d.batch_id)
    await (await db()).execute({
      sql: 'INSERT INTO entries(id,batch_id,kind,date,label,qty,amount,note,by) VALUES(?,?,?,?,?,?,?,?,?)',
      args: [uid(), d.batch_id, d.kind, d.date, d.label ?? '', Number(d.qty) || 0, Number(d.amount) || 0, d.note ?? '', user],
    })
  })

export const deleteEntry = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    requireUser()
    await assertEntryOpen(id)
    await (await db()).execute({ sql: 'DELETE FROM entries WHERE id=?', args: [id] })
  })

export const updateEntry = createServerFn({ method: 'POST' })
  .validator((d: { id: string; date: string; label: string; qty: number; amount: number; note: string }) => d)
  .handler(async ({ data: d }) => {
    requireUser()
    await assertEntryOpen(d.id)
    await (await db()).execute({
      sql: 'UPDATE entries SET date=?,label=?,qty=?,amount=?,note=? WHERE id=?',
      args: [d.date, d.label ?? '', Number(d.qty) || 0, Number(d.amount) || 0, d.note ?? '', d.id],
    })
  })

export const updateBatch = createServerFn({ method: 'POST' })
  .validator((d: { id: string; name: string; date: string; chicks: number; price: number; phases: number; bag_kg: number }) => d)
  .handler(async ({ data: d }) => {
    requireUser()
    if (!(d.chicks > 0)) throw new Error('Enter the number of chicks.')
    await (await db()).execute({
      sql: 'UPDATE batches SET name=?,date=?,chicks=?,price=?,phases=?,bag_kg=? WHERE id=?',
      args: [d.name || 'Batch', d.date, d.chicks, d.price || 0, d.phases === 2 ? 2 : 3, d.bag_kg > 0 ? d.bag_kg : 50, d.id],
    })
  })

export const compareData = createServerFn({ method: 'GET' }).handler(async () => {
  requireUser()
  const c = await db()
  const b = await c.execute('SELECT * FROM batches ORDER BY date ASC')
  const e = await c.execute('SELECT * FROM entries')
  return { batches: plain<Batch>(b.rows), entries: plain<Entry>(e.rows) }
})

export const pushKey = createServerFn({ method: 'GET' }).handler(async () => {
  requireUser()
  return process.env.VAPID_PUBLIC_KEY ?? ''
})

export const savePushSub = createServerFn({ method: 'POST' })
  .validator((d: { endpoint: string; p256dh: string; auth: string; lang: string }) => d)
  .handler(async ({ data: d }) => {
    const user = requireUser()
    await (await db()).execute({
      sql: `INSERT INTO push_subs(endpoint,p256dh,auth,lang,who) VALUES(?,?,?,?,?)
            ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, lang=excluded.lang, who=excluded.who`,
      args: [d.endpoint, d.p256dh, d.auth, d.lang === 'sw' ? 'sw' : 'en', user],
    })
  })

export const removePushSub = createServerFn({ method: 'POST' })
  .validator((endpoint: string) => endpoint)
  .handler(async ({ data: endpoint }) => {
    requireUser()
    await (await db()).execute({ sql: 'DELETE FROM push_subs WHERE endpoint=?', args: [endpoint] })
  })

export const closeBatch = createServerFn({ method: 'POST' })
  .validator((d: { id: string; date: string }) => d)
  .handler(async ({ data: d }) => {
    requireUser()
    await (await db()).execute({ sql: 'UPDATE batches SET closed_at=? WHERE id=?', args: [d.date, d.id] })
  })

export const reopenBatch = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    requireUser()
    await (await db()).execute({ sql: 'UPDATE batches SET closed_at=NULL WHERE id=?', args: [id] })
  })
