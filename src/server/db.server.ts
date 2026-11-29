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
    ])
    // Added later for feed conversion ratio. Fails harmlessly if the column already exists.
    await c.execute('ALTER TABLE batches ADD COLUMN bag_kg REAL DEFAULT 50').catch(() => {})
    // Date the batch was closed (empty while the batch is still open)
    await c.execute('ALTER TABLE batches ADD COLUMN closed_at TEXT').catch(() => {})
  })()
  await ready
  return c
}
