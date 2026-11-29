// Runs once a day on Netlify (08:00 Nairobi time). Each person gets alerts for their own batches only.
import type { Config } from '@netlify/functions'
import webpush from 'web-push'
import { createClient } from '@libsql/client/web'
import { reminders, stats, type Batch, type Entry } from '../../src/lib/calc'
import { translate, type Lang } from '../../src/lib/i18n'

type Due = { name: string; batch: string; diff: number }

export default async () => {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, TURSO_URL, TURSO_TOKEN } = process.env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !TURSO_URL) { console.log('Phone alerts are not configured.'); return }
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:admin@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  const db = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN })

  const batches = (await db.execute('SELECT * FROM batches WHERE owner_id IS NOT NULL')).rows as unknown as (Batch & { owner_id: string })[]
  const dueByUser = new Map<string, Due[]>()
  for (const b of batches) {
    const es = (await db.execute({ sql: 'SELECT * FROM entries WHERE batch_id=?', args: [b.id] })).rows as unknown as Entry[]
    if (stats(b, es).alive <= 0) continue
    for (const r of reminders(b, es)) {
      if (r.diff < -7 || r.diff > 1) continue
      const list = dueByUser.get(String(b.owner_id)) ?? []
      list.push({ name: r.name, batch: b.name, diff: r.diff })
      dueByUser.set(String(b.owner_id), list)
    }
  }
  if (!dueByUser.size) { console.log('Nothing due today.'); return }

  const subs = (await db.execute('SELECT * FROM push_subs WHERE user_id IS NOT NULL')).rows
  for (const sub of subs) {
    const due = dueByUser.get(String(sub.user_id))
    if (!due?.length) continue
    const lang: Lang = sub.lang === 'sw' ? 'sw' : 'en'
    const when = (d: Due) => d.diff === 0 ? translate(lang, 'Due today') : d.diff === 1 ? translate(lang, 'Due tomorrow')
      : translate(lang, d.diff === -1 ? '{n} day overdue' : '{n} days overdue', { n: -d.diff })
    const body = due.map(d => `${translate(lang, d.name)} (${d.batch}): ${when(d)}`).join('\n')
    const message = JSON.stringify({ title: translate(lang, 'Vaccination due'), body, url: '/?tab=health&sub=vacc' })
    try {
      await webpush.sendNotification({ endpoint: String(sub.endpoint), keys: { p256dh: String(sub.p256dh), auth: String(sub.auth) } }, message)
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await db.execute({ sql: 'DELETE FROM push_subs WHERE endpoint=?', args: [String(sub.endpoint)] })
      else console.log('Could not send an alert:', code ?? e)
    }
  }
}

export const config: Config = { schedule: '0 5 * * *' }
