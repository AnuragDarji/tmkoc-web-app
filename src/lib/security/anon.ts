import 'server-only'
import crypto from 'node:crypto'
import { serverConfig } from '@/config/server'

let warned = false

function secret(): string | null {
  if (serverConfig.anonHashSecret.length >= 16) return serverConfig.anonHashSecret
  if (process.env.NODE_ENV === 'production') return null
  if (!warned) {
    warned = true
    console.warn('[security] ANON_HASH_SECRET not set — using an insecure development secret.')
  }
  return 'development-only-insecure-secret'
}

export function anonHashingAvailable() {
  return secret() !== null
}

/** HMAC-SHA256 of an anonymous token/ID, namespaced by purpose. Raw values are never stored. */
export function anonHash(value: string, purpose: 'owner' | 'visitor' | 'ip'): string {
  const s = secret()
  if (!s) throw new Error('ANON_HASH_SECRET is required in production')
  return crypto.createHmac('sha256', s).update(`${purpose}:${value}`).digest('hex')
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  return (fwd?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown').trim()
}
