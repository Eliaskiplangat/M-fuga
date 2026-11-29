import { addEntry } from '../api'

type Pending = { id: string; batch_id: string; kind: string; date: string; label?: string; qty?: number; amount?: number; note?: string }
export type NewEntry = Omit<Pending, 'id'>

const PK = 'bfm.pending', CK = 'bfm.cache2.'
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* storage full or blocked */ } },
}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(f => f())

export const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const pendingRaw = () => ls.get(PK) ?? '[]'
export const parsePending = (s: string): Pending[] => { try { return JSON.parse(s) } catch { return [] } }
const write = (l: Pending[]) => { ls.set(PK, JSON.stringify(l)); emit() }

export function queueEntry(p: NewEntry) { write([...parsePending(pendingRaw()), { ...p, id: crypto.randomUUID() }]) }
export function updatePending(id: string, d: Partial<NewEntry>) { write(parsePending(pendingRaw()).map(x => (x.id === id ? { ...x, ...d } : x))) }
export function removePending(id: string) { write(parsePending(pendingRaw()).filter(x => x.id !== id)) }
export const isOffline = (e?: unknown) => (typeof navigator !== 'undefined' && !navigator.onLine) || e instanceof TypeError

export async function saveEntry(d: NewEntry): Promise<'saved' | 'queued'> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) { queueEntry(d); return 'queued' }
  try { await addEntry({ data: d }); return 'saved' } catch (e) {
    if (isOffline(e)) { queueEntry(d); return 'queued' }
    throw e
  }
}

let syncing = false
export async function syncPending(): Promise<number> {
  if (syncing) return 0
  syncing = true
  let sent = 0
  try {
    for (const p of parsePending(pendingRaw())) {
      const { id, ...d } = p
      try { await addEntry({ data: d }); sent++; removePending(id) } catch { break }
    }
  } finally { syncing = false }
  return sent
}

export const saveCache = (key: string, v: unknown) => ls.set(CK + key, JSON.stringify(v))
export function readCache<T>(key: string): T | null { try { return JSON.parse(ls.get(CK + key) ?? 'null') } catch { return null } }

/** Forget everything saved on this phone for the previous account (saved data and entries waiting to upload). */
export function clearLocal() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('bfm.cache') || k === PK) localStorage.removeItem(k) } catch { /* storage blocked */ }
  emit()
}
/** If a different person signs in on this phone, their predecessor's saved data is cleared first. */
export function rememberUser(id: string) {
  const last = ls.get('bfm.uid')
  if (last && last !== id) clearLocal()
  ls.set('bfm.uid', id)
}
