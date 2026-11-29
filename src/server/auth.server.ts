import { createHmac, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie, deleteCookie } from '@tanstack/react-start/server'
import { normIdent, sameSecret } from './crypto.server'

const NAME = 'farm_session'
const mac = (p: string) =>
  createHmac('sha256', process.env.SESSION_SECRET || 'dev-secret').update(p).digest('base64url')

/** The cookie holds the account id and its session version. Changing a password bumps the version, which signs every other device out. */
export function startSession(uid: string, v: number) {
  const p = Buffer.from(`${uid}.${v}`).toString('base64url')
  setCookie(NAME, `${p}.${mac(p)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90,
    secure: process.env.NODE_ENV === 'production',
  })
}
export const endSession = () => deleteCookie(NAME)

export function readSession(): { uid: string; v: number } | null {
  const tok = getCookie(NAME)
  if (!tok) return null
  const [p, sig] = tok.split('.')
  if (!p || !sig) return null
  const a = Buffer.from(sig), b = Buffer.from(mac(p))
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const raw = Buffer.from(p, 'base64url').toString()
  const i = raw.lastIndexOf('.')
  const v = Number(raw.slice(i + 1))
  return i > 0 && Number.isFinite(v) ? { uid: raw.slice(0, i), v } : null
}

/** Sign-up needs this code when one is set. SIGNUP_CODE wins, then the old FARM_CODE. SIGNUP_OPEN=true makes sign-up public. */
export const signupCode = () => (process.env.SIGNUP_OPEN === 'true' ? '' : process.env.SIGNUP_CODE || process.env.FARM_CODE || '')
export const codeOk = (given: string) => { const need = signupCode(); return !need || sameSecret(given, need) }
/** The owner's login. Signing up with it makes that account the admin and hands it the batches saved before accounts existed. */
export const adminIdent = () => normIdent(process.env.ADMIN_LOGIN || '')
