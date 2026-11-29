import { createServerFn } from '@tanstack/react-start'
import { db } from './server/db.server'
import { adminIdent, codeOk, endSession, readSession, signupCode, startSession } from './server/auth.server'
import { checkPassword, hashPassword, normIdent, tempPassword } from './server/crypto.server'
import { KINDS, type Batch, type Entry } from './lib/calc'

type User = { id: string; name: string; admin: boolean }
const uid = () => crypto.randomUUID()
const plain = <T,>(rows: unknown[]) => rows.map(r => ({ ...(r as object) })) as T[]

// ---------- who is asking ----------
async function getUser(): Promise<User | null> {
  const s = readSession()
  if (!s) return null
  const r = await (await db()).execute({ sql: 'SELECT id,name,v,is_admin FROM users WHERE id=?', args: [s.uid] })
  const u = r.rows[0]
  if (!u || Number(u.v) !== s.v) return null
  return { id: String(u.id), name: String(u.name), admin: !!u.is_admin }
}
async function requireUser(): Promise<User> {
  const u = await getUser()
  if (!u) throw new Error('Please sign in again.')
  return u
}
async function requireAdmin() {
  const u = await requireUser()
  if (!u.admin) throw new Error('Not allowed.')
  return u
}

// ---------- every query is limited to the signed-in account's own batches ----------
async function ownBatch(userId: string, batchId: string) {
  const r = await (await db()).execute({ sql: 'SELECT closed_at FROM batches WHERE id=? AND owner_id=?', args: [batchId, userId] })
  if (!r.rows[0]) throw new Error('Batch not found.')
  return r.rows[0]
}
async function ownOpenBatch(userId: string, batchId: string) {
  if ((await ownBatch(userId, batchId)).closed_at) throw new Error('This batch is closed.')
}
async function ownOpenEntry(userId: string, entryId: string) {
  const r = await (await db()).execute({
    sql: 'SELECT b.closed_at FROM entries e JOIN batches b ON b.id=e.batch_id WHERE e.id=? AND b.owner_id=?',
    args: [entryId, userId],
  })
  if (!r.rows[0]) throw new Error('Entry not found.')
  if (r.rows[0].closed_at) throw new Error('This batch is closed.')
}

// ---------- slowing down password guessing: 5 wrong tries, then a 15 minute wait ----------
const WINDOW = 15 * 60 * 1000
async function isLocked(key: string, max: number) {
  const r = await (await db()).execute({ sql: 'SELECT fails,first_at FROM auth_throttle WHERE id=?', args: [key] })
  const row = r.rows[0]
  return !!row && Date.now() - Number(row.first_at) <= WINDOW && Number(row.fails) >= max
}
async function addFail(key: string) {
  const now = Date.now()
  await (await db()).execute({
    sql: `INSERT INTO auth_throttle(id,fails,first_at) VALUES(?,1,?)
          ON CONFLICT(id) DO UPDATE SET
            fails = CASE WHEN ? - first_at > ${WINDOW} THEN 1 ELSE fails + 1 END,
            first_at = CASE WHEN ? - first_at > ${WINDOW} THEN ? ELSE first_at END`,
    args: [key, now, now, now, now],
  })
}
const clearFails = async (key: string) => { await (await db()).execute({ sql: 'DELETE FROM auth_throttle WHERE id=?', args: [key] }) }

// ---------- accounts ----------
export const authInfo = createServerFn({ method: 'GET' }).handler(async () => ({ needsCode: !!signupCode() }))
export const me = createServerFn({ method: 'GET' }).handler(async () => getUser())

export const signUp = createServerFn({ method: 'POST' })
  .validator((d: { name: string; ident: string; password: string; code: string }) => d)
  .handler(async ({ data }): Promise<User> => {
    const name = data.name.trim().slice(0, 40)
    if (!name) throw new Error('Enter your name.')
    const ident = normIdent(data.ident)
    if (!ident) throw new Error('Enter a valid email or phone number.')
    if (data.password.length < 8 || data.password.length > 200) throw new Error('Password must be at least 8 characters.')
    if (await isLocked('signup-code', 20)) throw new Error('Too many tries. Wait 15 minutes and try again.')
    if (!codeOk(data.code || '')) { await addFail('signup-code'); throw new Error('Wrong invitation code.') }
    const c = await db()
    if ((await c.execute({ sql: 'SELECT 1 FROM users WHERE ident=?', args: [ident] })).rows.length) {
      throw new Error('That email or phone number already has an account. Sign in instead.')
    }
    const id = uid()
    const admin = !!adminIdent() && ident === adminIdent()
    await c.execute({
      sql: 'INSERT INTO users(id,name,ident,pw,v,is_admin,created) VALUES(?,?,?,?,1,?,?)',
      args: [id, name, ident, await hashPassword(data.password), admin ? 1 : 0, new Date().toISOString().slice(0, 10)],
    })
    if (admin) {
      // The owner's first sign-up takes over everything saved before accounts existed
      await c.batch([
        { sql: 'UPDATE batches SET owner_id=? WHERE owner_id IS NULL', args: [id] },
        { sql: 'UPDATE push_subs SET user_id=? WHERE user_id IS NULL', args: [id] },
      ])
    }
    startSession(id, 1)
    return { id, name, admin }
  })

export const signIn = createServerFn({ method: 'POST' })
  .validator((d: { ident: string; password: string }) => d)
  .handler(async ({ data }): Promise<User> => {
    const ident = normIdent(data.ident)
    const key = `login:${ident || data.ident.trim().toLowerCase().slice(0, 80)}`
    if (await isLocked(key, 5)) throw new Error('Too many tries. Wait 15 minutes and try again.')
    const r = ident ? await (await db()).execute({ sql: 'SELECT id,name,pw,v,is_admin FROM users WHERE ident=?', args: [ident] }) : { rows: [] }
    const u = r.rows[0]
    if (!u || !(await checkPassword(data.password.slice(0, 200), String(u.pw)))) {
      await addFail(key)
      throw new Error('Wrong email, phone or password.')
    }
    await clearFails(key)
    startSession(String(u.id), Number(u.v))
    return { id: String(u.id), name: String(u.name), admin: !!u.is_admin }
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => { endSession() })

export const changePassword = createServerFn({ method: 'POST' })
  .validator((d: { current: string; next: string }) => d)
  .handler(async ({ data }) => {
    const user = await requireUser()
    if (data.next.length < 8 || data.next.length > 200) throw new Error('Password must be at least 8 characters.')
    const c = await db()
    const r = await c.execute({ sql: 'SELECT pw,v FROM users WHERE id=?', args: [user.id] })
    if (!r.rows[0] || !(await checkPassword(data.current.slice(0, 200), String(r.rows[0].pw)))) throw new Error('Wrong current password.')
    const v = Number(r.rows[0].v) + 1
    await c.execute({ sql: 'UPDATE users SET pw=?, v=? WHERE id=?', args: [await hashPassword(data.next), v, user.id] })
    startSession(user.id, v) // keeps this phone signed in, signs out every other device
  })

export const listAccounts = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin()
  const r = await (await db()).execute(
    'SELECT u.id,u.name,u.ident,u.created,(SELECT COUNT(*) FROM batches b WHERE b.owner_id=u.id) AS n FROM users u ORDER BY u.created DESC, u.name')
  return plain<{ id: string; name: string; ident: string; created: string; n: number }>(r.rows)
})

export const resetPassword = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    const temp = tempPassword()
    const c = await db()
    const r = await c.execute({ sql: 'UPDATE users SET pw=?, v=v+1 WHERE id=?', args: [await hashPassword(temp), id] })
    if (!r.rowsAffected) throw new Error('Account not found.')
    return { temp }
  })

// ---------- batches ----------
export const listBatches = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await requireUser()
  const r = await (await db()).execute({ sql: 'SELECT * FROM batches WHERE owner_id=? ORDER BY date DESC', args: [user.id] })
  return plain<Batch>(r.rows)
})

export const getBatch = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const user = await requireUser()
    const c = await db()
    const b = await c.execute({ sql: 'SELECT * FROM batches WHERE id=? AND owner_id=?', args: [id, user.id] })
    const batch = plain<Batch>(b.rows)[0] ?? null
    if (!batch) return { batch: null, entries: [] as Entry[] }
    const e = await c.execute({ sql: 'SELECT * FROM entries WHERE batch_id=? ORDER BY date DESC', args: [id] })
    return { batch, entries: plain<Entry>(e.rows) }
  })

export const createBatch = createServerFn({ method: 'POST' })
  .validator((d: { name: string; date: string; chicks: number; price: number; phases: number; bag_kg: number }) => d)
  .handler(async ({ data }) => {
    const user = await requireUser()
    if (!(data.chicks > 0)) throw new Error('Enter the number of chicks.')
    const id = uid()
    await (await db()).execute({
      sql: 'INSERT INTO batches(id,name,date,chicks,price,phases,bag_kg,owner_id) VALUES(?,?,?,?,?,?,?,?)',
      args: [id, data.name || 'Batch', data.date, data.chicks, data.price || 0, data.phases === 2 ? 2 : 3, data.bag_kg > 0 ? data.bag_kg : 50, user.id],
    })
    return id
  })

export const updateBatch = createServerFn({ method: 'POST' })
  .validator((d: { id: string; name: string; date: string; chicks: number; price: number; phases: number; bag_kg: number }) => d)
  .handler(async ({ data: d }) => {
    const user = await requireUser()
    if (!(d.chicks > 0)) throw new Error('Enter the number of chicks.')
    await ownBatch(user.id, d.id)
    await (await db()).execute({
      sql: 'UPDATE batches SET name=?,date=?,chicks=?,price=?,phases=?,bag_kg=? WHERE id=? AND owner_id=?',
      args: [d.name || 'Batch', d.date, d.chicks, d.price || 0, d.phases === 2 ? 2 : 3, d.bag_kg > 0 ? d.bag_kg : 50, d.id, user.id],
    })
  })

export const deleteBatch = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const user = await requireUser()
    await ownBatch(user.id, id)
    await (await db()).batch([
      { sql: 'DELETE FROM entries WHERE batch_id=?', args: [id] },
      { sql: 'DELETE FROM batches WHERE id=? AND owner_id=?', args: [id, user.id] },
    ])
  })

export const closeBatch = createServerFn({ method: 'POST' })
  .validator((d: { id: string; date: string }) => d)
  .handler(async ({ data: d }) => {
    const user = await requireUser()
    await ownBatch(user.id, d.id)
    await (await db()).execute({ sql: 'UPDATE batches SET closed_at=? WHERE id=? AND owner_id=?', args: [d.date, d.id, user.id] })
  })

export const reopenBatch = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const user = await requireUser()
    await ownBatch(user.id, id)
    await (await db()).execute({ sql: 'UPDATE batches SET closed_at=NULL WHERE id=? AND owner_id=?', args: [id, user.id] })
  })

export const compareData = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await requireUser()
  const c = await db()
  const b = await c.execute({ sql: 'SELECT * FROM batches WHERE owner_id=? ORDER BY date ASC', args: [user.id] })
  const e = await c.execute({ sql: 'SELECT * FROM entries WHERE batch_id IN (SELECT id FROM batches WHERE owner_id=?)', args: [user.id] })
  return { batches: plain<Batch>(b.rows), entries: plain<Entry>(e.rows) }
})

// ---------- entries ----------
export const addEntry = createServerFn({ method: 'POST' })
  .validator((d: { batch_id: string; kind: string; date: string; label?: string; qty?: number; amount?: number; note?: string }) => d)
  .handler(async ({ data: d }) => {
    const user = await requireUser()
    if (!(KINDS as readonly string[]).includes(d.kind)) throw new Error('Unknown record type.')
    await ownOpenBatch(user.id, d.batch_id)
    await (await db()).execute({
      sql: 'INSERT INTO entries(id,batch_id,kind,date,label,qty,amount,note,by) VALUES(?,?,?,?,?,?,?,?,?)',
      args: [uid(), d.batch_id, d.kind, d.date, d.label ?? '', Number(d.qty) || 0, Number(d.amount) || 0, d.note ?? '', user.name],
    })
  })

export const updateEntry = createServerFn({ method: 'POST' })
  .validator((d: { id: string; date: string; label: string; qty: number; amount: number; note: string }) => d)
  .handler(async ({ data: d }) => {
    const user = await requireUser()
    await ownOpenEntry(user.id, d.id)
    await (await db()).execute({
      sql: 'UPDATE entries SET date=?,label=?,qty=?,amount=?,note=? WHERE id=?',
      args: [d.date, d.label ?? '', Number(d.qty) || 0, Number(d.amount) || 0, d.note ?? '', d.id],
    })
  })

export const deleteEntry = createServerFn({ method: 'POST' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const user = await requireUser()
    await ownOpenEntry(user.id, id)
    await (await db()).execute({ sql: 'DELETE FROM entries WHERE id=?', args: [id] })
  })

// ---------- phone alerts ----------
export const pushKey = createServerFn({ method: 'GET' }).handler(async () => {
  await requireUser()
  return process.env.VAPID_PUBLIC_KEY ?? ''
})

export const savePushSub = createServerFn({ method: 'POST' })
  .validator((d: { endpoint: string; p256dh: string; auth: string; lang: string }) => d)
  .handler(async ({ data: d }) => {
    const user = await requireUser()
    await (await db()).execute({
      sql: `INSERT INTO push_subs(endpoint,p256dh,auth,lang,who,user_id) VALUES(?,?,?,?,?,?)
            ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, lang=excluded.lang, who=excluded.who, user_id=excluded.user_id`,
      args: [d.endpoint, d.p256dh, d.auth, d.lang === 'sw' ? 'sw' : 'en', user.name, user.id],
    })
  })

export const removePushSub = createServerFn({ method: 'POST' })
  .validator((endpoint: string) => endpoint)
  .handler(async ({ data: endpoint }) => {
    const user = await requireUser()
    await (await db()).execute({ sql: 'DELETE FROM push_subs WHERE endpoint=? AND user_id=?', args: [endpoint, user.id] })
  })
