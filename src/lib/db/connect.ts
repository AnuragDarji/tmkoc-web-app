/**
 * Centralised MongoDB connection for Next.js on Vercel serverless / Fluid compute.
 *
 *  - ONE cached connection + ONE in-flight promise per server instance, stored on globalThis
 *    so warm invocations (and dev hot reloads) reuse it. Concurrent requests await the same promise.
 *  - Never call mongoose.connect() anywhere else — routes, services and scripts all use connectDB().
 *  - Failed attempts clear the cached promise so the next request retries.
 *  - Each Vercel instance has its OWN pool: keep MONGODB_MAX_POOL_SIZE small so
 *    (instances × pool) stays under your Atlas tier's connection limit.
 *  - Connections are NOT closed after each request; attachDatabasePool lets Vercel close idle
 *    sockets before an instance is suspended.
 *
 * No 'server-only' import so CLI scripts can share it; it refuses to run in a browser.
 */
import dns from 'node:dns'
import mongoose, { type ConnectOptions } from 'mongoose'

if (typeof window !== 'undefined') throw new Error('connectDB must never run in the browser')

export class DatabaseNotConfiguredError extends Error {
  readonly code = 'DB_NOT_CONFIGURED'
  constructor() {
    super('MONGODB_URI is not configured')
    this.name = 'DatabaseNotConfiguredError'
  }
}

export class DatabaseUnavailableError extends Error {
  readonly code = 'DB_UNAVAILABLE'
  constructor(message: string) {
    super(message)
    this.name = 'DatabaseUnavailableError'
  }
}

interface MongooseCache {
  conn: typeof mongoose | null
  promise: Promise<typeof mongoose> | null
  listeners: boolean
  poolAttached: boolean
  attempts: number
  connectedAt: number | null
  lastError: { at: number; message: string } | null
  /** Consecutive failed attempts and the time before which we fail fast (outage circuit breaker). */
  failures: number
  retryAfter: number
}

declare global {
  var mongooseCache: MongooseCache | undefined
}

const cached: MongooseCache = (globalThis.mongooseCache ??= {
  conn: null,
  promise: null,
  listeners: false,
  poolAttached: false,
  attempts: 0,
  connectedAt: null,
  lastError: null,
  failures: 0,
  retryAfter: 0,
})

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)

export const READY_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'] as const

export function connectionOptions(): ConnectOptions {
  return {
    dbName: process.env.MONGODB_DB || 'tmkoc',
    appName: process.env.MONGODB_APP_NAME || 'gokuldham-noir',
    // Per-instance pool. Keep small on serverless: many instances × pool = total Atlas connections.
    maxPoolSize: num(process.env.MONGODB_MAX_POOL_SIZE, 10),
    minPoolSize: 0,
    maxIdleTimeMS: num(process.env.MONGODB_MAX_IDLE_MS, 30_000),
    waitQueueTimeoutMS: num(process.env.MONGODB_WAIT_QUEUE_TIMEOUT_MS, 10_000),
    serverSelectionTimeoutMS: num(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS, 8_000),
    connectTimeoutMS: num(process.env.MONGODB_CONNECT_TIMEOUT_MS, 10_000),
    socketTimeoutMS: num(process.env.MONGODB_SOCKET_TIMEOUT_MS, 45_000),
    heartbeatFrequencyMS: 10_000,
    retryReads: true,
    retryWrites: true,
    // Fail fast instead of queueing operations while disconnected.
    bufferCommands: false,
    // Indexes are created by `npm run db:indexes`, not on every cold start in production.
    autoIndex: process.env.NODE_ENV !== 'production',
  }
}

/** Strip connection strings / credentials from anything that might be logged. */
export function redact(message: string): string {
  return message
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, 'mongodb://[redacted]')
    .replace(/(password|pwd|user(?:name)?)=([^&\s]+)/gi, '$1=[redacted]')
}

function log(level: 'info' | 'warn' | 'error', msg: string) {
  if (process.env.NODE_ENV === 'test' || process.env.DB_SILENT === '1') return
  console[level](`[db] ${msg}`)
}

function attachListeners() {
  if (cached.listeners) return
  cached.listeners = true
  const c = mongoose.connection
  c.on('connected', () => log('info', `connected (pool ≤ ${connectionOptions().maxPoolSize})`))
  c.on('reconnected', () => log('info', 'reconnected'))
  c.on('disconnected', () => {
    log('warn', 'disconnected — next request will reconnect')
    cached.conn = null
    cached.promise = null
  })
  c.on('error', (err: Error) => {
    cached.lastError = { at: Date.now(), message: redact(err.message) }
    log('error', `connection error: ${redact(err.message)}`)
  })
}

async function attachVercelPool() {
  if (cached.poolAttached || !process.env.VERCEL) return
  try {
    const { attachDatabasePool } = await import('@vercel/functions')
    attachDatabasePool(mongoose.connection.getClient() as unknown as Parameters<typeof attachDatabasePool>[0])
    cached.poolAttached = true
  } catch (err) {
    log('warn', `attachDatabasePool unavailable: ${(err as Error).message}`)
  }
}

/**
 * `mongodb+srv://` URIs need a DNS SRV lookup. Some routers, ISPs and Windows setups refuse SRV
 * queries from Node ("querySrv ECONNREFUSED" / "ETIMEOUT"), even though browsing works. When
 * that happens we switch Node's resolver to public DNS once and retry.
 * Override with MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1 — or MONGODB_DNS_SERVERS=off to disable.
 */
const SRV_LOOKUP_FAILED = /querySrv|queryTxt|_mongodb\._tcp/i
let publicDnsApplied = false

function switchToPublicDns(): boolean {
  const setting = (process.env.MONGODB_DNS_SERVERS ?? '').trim()
  if (publicDnsApplied || setting.toLowerCase() === 'off') return false
  const servers = setting ? setting.split(',').map((s) => s.trim()).filter(Boolean) : ['1.1.1.1', '8.8.8.8', '1.0.0.1', '8.8.4.4']
  try {
    dns.setServers(servers)
    publicDnsApplied = true
    log('warn', `SRV lookup failed with system DNS; retrying with ${servers.join(', ')}`)
    return true
  } catch (err) {
    log('error', `could not switch DNS servers: ${(err as Error).message}`)
    return false
  }
}

// Apply up front when configured explicitly, so the first attempt already uses it.
if (process.env.MONGODB_DNS_SERVERS && process.env.MONGODB_DNS_SERVERS.trim().toLowerCase() !== 'off') switchToPublicDns()

/** Returns the shared Mongoose instance, connecting at most once per instance at a time. */
export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new DatabaseNotConfiguredError()

  const state = mongoose.connection.readyState
  // Warm path: healthy cached connection.
  if (cached.conn && state === 1) return cached.conn
  // A cached connection that has dropped (0) or is closing (3) is stale.
  if (cached.conn && (state === 0 || state === 3)) {
    cached.conn = null
    cached.promise = null
  }

  // During an outage, fail fast for a short, exponentially growing window instead of letting every
  // request open new sockets against a database that is down (protects Atlas and function time).
  if (!cached.promise && Date.now() < cached.retryAfter) {
    throw new DatabaseUnavailableError('Database temporarily unavailable')
  }

  if (!cached.promise) {
    attachListeners()
    cached.attempts += 1
    const attempt = cached.attempts
    const started = Date.now()
    log('info', `connecting (attempt ${attempt})`)
    mongoose.set('strictQuery', true)
    cached.promise = mongoose
      .connect(uri, connectionOptions())
      .catch((err: Error) => {
        // SRV lookup refused by the local DNS → retry once through public DNS.
        if (uri.startsWith('mongodb+srv://') && SRV_LOOKUP_FAILED.test(err?.message ?? '') && switchToPublicDns()) {
          return mongoose.connect(uri, connectionOptions())
        }
        throw err
      })
      .then(async (m) => {
        cached.connectedAt = Date.now()
        cached.failures = 0
        cached.retryAfter = 0
        log('info', `ready in ${Date.now() - started}ms`)
        await attachVercelPool()
        return m
      })
      .catch((err: Error) => {
        // Runs exactly once per attempt, however many requests await it, and independently
        // of the 'disconnected' event (which may fire first). Clearing the promise lets a
        // later request retry; the cooldown prevents a connection storm during an outage.
        cached.promise = null
        cached.conn = null
        cached.failures += 1
        const base = num(process.env.MONGODB_RETRY_COOLDOWN_MS, 1000)
        cached.retryAfter = Date.now() + Math.min(base * 2 ** (cached.failures - 1), 15_000)
        const message = redact(err?.message || 'connection failed')
        cached.lastError = { at: Date.now(), message }
        log('error', `connect failed (${cached.failures} in a row): ${message}`)
        throw err
      })
  }

  try {
    cached.conn = await cached.promise
    return cached.conn
  } catch {
    cached.conn = null
    throw new DatabaseUnavailableError('Database temporarily unavailable')
  }
}

/** Round-trip ping used by /api/health. */
export async function pingDB(timeoutMs = 3000): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const started = Date.now()
  try {
    const m = await connectDB()
    const db = m.connection.db
    if (!db) throw new Error('no database handle')
    await Promise.race([
      db.admin().command({ ping: 1 }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('ping timeout')), timeoutMs)),
    ])
    return { ok: true, latencyMs: Date.now() - started }
  } catch (err) {
    return { ok: false, latencyMs: Date.now() - started, error: err instanceof DatabaseNotConfiguredError ? 'not-configured' : 'unavailable' }
  }
}

export function connectionStatus() {
  const o = connectionOptions()
  return {
    configured: Boolean(process.env.MONGODB_URI),
    state: (READY_STATES as readonly string[])[Number(mongoose.connection.readyState)] ?? 'unknown',
    attempts: cached.attempts,
    connectedAt: cached.connectedAt ? new Date(cached.connectedAt).toISOString() : null,
    lastError: cached.lastError ? { at: new Date(cached.lastError.at).toISOString(), message: cached.lastError.message } : null,
    consecutiveFailures: cached.failures,
    retryAfter: cached.retryAfter > Date.now() ? new Date(cached.retryAfter).toISOString() : null,
    pool: { maxPoolSize: o.maxPoolSize, minPoolSize: o.minPoolSize, maxIdleTimeMS: o.maxIdleTimeMS },
    vercelPoolAttached: cached.poolAttached,
  }
}

/** For CLI scripts and tests only — web requests must NOT disconnect. */
export async function disconnectDB() {
  await mongoose.disconnect()
  cached.conn = null
  cached.promise = null
}

/** Test helper: reset module cache state. */
export function __resetDbCacheForTests() {
  Object.assign(cached, { conn: null, promise: null, attempts: 0, connectedAt: null, lastError: null, failures: 0, retryAfter: 0 })
}