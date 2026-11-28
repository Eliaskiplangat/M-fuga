import { pushKey, removePushSub, savePushSub } from '../api'
import type { Lang } from './i18n'

// Push alerts need the installed app (service worker), so they only work on the live site.
export const pushSupported = () =>
  typeof window !== 'undefined' && import.meta.env.PROD &&
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const toBytes = (s: string) => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
const reg = () => navigator.serviceWorker.ready
const payload = (sub: PushSubscription, lang: Lang) => {
  const j = sub.toJSON()
  return { endpoint: j.endpoint!, p256dh: j.keys!.p256dh, auth: j.keys!.auth, lang }
}

/** Returns true if this phone is subscribed, and refreshes the saved language. */
export async function refreshPush(lang: Lang) {
  const sub = await (await reg()).pushManager.getSubscription()
  if (!sub) return false
  await savePushSub({ data: payload(sub, lang) }).catch(() => {})
  return true
}

export async function enablePush(lang: Lang) {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications were not allowed.')
  const key = await pushKey()
  if (!key) throw new Error('Phone alerts are not set up on the server yet.')
  const r = await reg()
  const sub = (await r.pushManager.getSubscription()) ??
    (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) as BufferSource }))
  await savePushSub({ data: payload(sub, lang) })
}

export async function disablePush() {
  const sub = await (await reg()).pushManager.getSubscription()
  if (sub) { await removePushSub({ data: sub.endpoint }); await sub.unsubscribe() }
}
