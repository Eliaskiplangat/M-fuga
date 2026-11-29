import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

/** Passwords are stored as a random salt plus a scrypt hash, never as text. */
export async function hashPassword(pw: string) {
  const salt = randomBytes(16)
  const hash = await scrypt(pw, salt, 64)
  return `${salt.toString('base64')}:${hash.toString('base64')}`
}

export async function checkPassword(pw: string, stored: string) {
  const [s, h] = stored.split(':')
  if (!s || !h) return false
  const expected = Buffer.from(h, 'base64')
  const actual = await scrypt(pw, Buffer.from(s, 'base64'), expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export const sameSecret = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** Turns what someone typed into one standard form: a lower-case email, or a phone number like +2547XXXXXXXX. Empty if invalid. */
export function normIdent(input: string) {
  const t = input.trim().toLowerCase()
  if (t.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? t : ''
  let p = t.replace(/[\s\-().]/g, '')
  if (/^0\d{9}$/.test(p)) p = '+254' + p.slice(1)          // 0712 345 678
  else if (/^254\d{9}$/.test(p)) p = '+' + p               // 254712345678
  return /^\+?\d{7,15}$/.test(p) ? p : ''
}

/** A temporary password an admin can read out. No look-alike characters. */
export function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(randomBytes(10), (b: number) => chars[b % chars.length]).join('')
}
