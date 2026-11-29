import { createClient, type Client } from '@libsql/client'

let client: Client | undefined
let ready: Promise<unknown> | undefined

export async function db() {
  client ??= createClient({
    url: process.env.TURSO_URL || 'file:farm.db',
    authToken: process.env.TURSO_TOKEN || undefined,
  })
  const c = client
  ready ??= (async () => {
    await c.batch([
      `CREATE TABLE IF NOT EXISTS batches(
        id TEXT PRIMARY KEY, name TEXT, date TEXT, chicks INTEGER, price REAL, phases INTEGER)`,
      `CREATE TABLE IF NOT EXISTS entries(
        id TEXT PRIMARY KEY, batch_id TEXT, kind TEXT, date TEXT,
        label TEXT DEFAULT '', qty REAL DEFAULT 0, amount REAL DEFAULT 0,
        note TEXT DEFAULT '', by TEXT DEFAULT '')`,
      `CREATE INDEX IF NOT EXISTS entries_batch ON entries(batch_id)`,
      `CREATE TABLE IF NOT EXISTS push_subs(
        endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, lang TEXT DEFAULT 'en', who TEXT DEFAULT '')`,
      `CREATE TABLE IF NOT EXISTS users(
        id TEXT PRIMARY KEY, name TEXT, ident TEXT UNIQUE, pw TEXT, v INTEGER DEFAULT 1, is_admin INTEGER DEFAULT 0, created TEXT)`,
      `CREATE TABLE IF NOT EXISTS auth_throttle(id TEXT PRIMARY KEY, fails INTEGER, first_at INTEGER)`,
    ])
    // Columns added in later versions. Each fails harmlessly if it already exists.
    for (const sql of [
      'ALTER TABLE batches ADD COLUMN bag_kg REAL DEFAULT 50',
      'ALTER TABLE batches ADD COLUMN closed_at TEXT',
      'ALTER TABLE batches ADD COLUMN owner_id TEXT',
      'ALTER TABLE push_subs ADD COLUMN user_id TEXT',
    ]) await c.execute(sql).catch(() => {})
    await c.execute('CREATE INDEX IF NOT EXISTS batches_owner ON batches(owner_id)')
  })()
  await ready
  return c
}
