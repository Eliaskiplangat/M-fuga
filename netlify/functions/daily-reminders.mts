// Runs once a day on Netlify (08:00 Nairobi time) and sends vaccination alerts to every phone that turned alerts on.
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

  const batches = (await db.execute('SELECT * FROM batches')).rows as unknown as Batch[]
  const due: Due[] = []
  for (const b of batches) {
    const es = (await db.execute({ sql: 'SELECT * FROM entries WHERE batch_id=?', args: [b.id] })).rows as unknown as Entry[]
    if (stats(b, es).alive <= 0) continue
    for (const r of reminders(b, es)) {
      if (r.diff >= -7 && r.diff <= 1) due.push({ name: r.name, batch: b.name, diff: r.diff })
    }
  }
  if (!due.length) { console.log('Nothing due today.'); return }

  const subs = (await db.execute('SELECT * FROM push_subs')).rows
  for (const sub of subs) {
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
