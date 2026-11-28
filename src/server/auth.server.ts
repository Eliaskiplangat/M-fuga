import { createHmac, timingSafeEqual } from 'node:crypto'
import { getCookie, setCookie, deleteCookie } from '@tanstack/react-start/server'

const NAME = 'farm_session'
const mac = (p: string) =>
  createHmac('sha256', process.env.SESSION_SECRET || 'dev-secret').update(p).digest('base64url')

export function startSession(user: string) {
  const p = Buffer.from(user).toString('base64url')
  setCookie(NAME, `${p}.${mac(p)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90,
    secure: process.env.NODE_ENV === 'production',
  })
}
export const endSession = () => deleteCookie(NAME)

export function currentUser(): string | null {
  const tok = getCookie(NAME)
  if (!tok) return null
  const [p, sig] = tok.split('.')
  if (!p || !sig) return null
  const a = Buffer.from(sig), b = Buffer.from(mac(p))
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  return Buffer.from(p, 'base64url').toString()
}
export function requireUser() {
  const u = currentUser()
  if (!u) throw new Error('Please sign in again.')
  return u
}
export const codeOk = (c: string) =>
  !!process.env.FARM_CODE && c.length === process.env.FARM_CODE.length &&
  timingSafeEqual(Buffer.from(c), Buffer.from(process.env.FARM_CODE))
