/**
 * connectDB() behaviour under serverless conditions, with mongoose.connect stubbed
 * (no real database): cold start, concurrent cold starts, warm reuse, failure + retry,
 * dropped connections, and secret redaction.
 */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import {
  __resetDbCacheForTests,
  connectDB,
  connectionOptions,
  DatabaseNotConfiguredError,
  DatabaseUnavailableError,
  redact,
} from '../src/lib/db/connect'

let state = 0
let calls = 0
let mode: 'ok' | 'fail' = 'ok'
Object.defineProperty(mongoose.connection, 'readyState', { get: () => state, configurable: true })
;(mongoose as unknown as { connect: unknown }).connect = async () => {
  calls++
  await new Promise((r) => setTimeout(r, 30))
  if (mode === 'fail') {
    state = 0
    // The real driver emits 'disconnected' before the connect promise rejects.
    mongoose.connection.emit('disconnected')
    throw new Error('connect ECONNREFUSED mongodb+srv://admin:s3cret@cluster0.example.net/tmkoc')
  }
  state = 1
  return mongoose
}

beforeEach(() => {
  __resetDbCacheForTests()
  state = 0
  calls = 0
  mode = 'ok'
  process.env.MONGODB_URI = 'mongodb+srv://admin:s3cret@cluster0.example.net'
  process.env.MONGODB_RETRY_COOLDOWN_MS = '40'
})

test('throws a typed error when MONGODB_URI is missing (no import-time crash)', async () => {
  delete process.env.MONGODB_URI
  await assert.rejects(connectDB(), DatabaseNotConfiguredError)
  assert.equal(calls, 0)
})

test('cold start: 50 concurrent requests share ONE connection attempt', async () => {
  const results = await Promise.all(Array.from({ length: 50 }, () => connectDB()))
  assert.equal(calls, 1)
  assert.ok(results.every((r) => r === mongoose))
})

test('warm invocations reuse the cached connection without reconnecting', async () => {
  await connectDB()
  for (let i = 0; i < 20; i++) await connectDB()
  assert.equal(calls, 1)
})

test('failed attempt clears the cached promise so the next request retries', async () => {
  mode = 'fail'
  const failures = await Promise.allSettled(Array.from({ length: 10 }, () => connectDB()))
  assert.equal(calls, 1, 'concurrent failing requests still share one attempt')
  for (const f of failures) {
    assert.equal(f.status, 'rejected')
    const err = (f as PromiseRejectedResult).reason as Error
    assert.ok(err instanceof DatabaseUnavailableError)
    assert.ok(!err.message.includes('s3cret') && !err.message.includes('mongodb'), 'no secrets in thrown error')
  }
  mode = 'ok'
  await assert.rejects(connectDB(), DatabaseUnavailableError, 'fails fast during the cooldown window')
  assert.equal(calls, 1, 'no connection storm while cooling down')
  await new Promise((r) => setTimeout(r, 60))
  await connectDB()
  assert.equal(calls, 2, 'recovered on the next request after the cooldown')
})

test('cooldown grows exponentially across consecutive failures and resets on success', async () => {
  mode = 'fail'
  await assert.rejects(connectDB())
  await new Promise((r) => setTimeout(r, 50)) // > 40ms
  await assert.rejects(connectDB())
  assert.equal(calls, 2)
  await new Promise((r) => setTimeout(r, 50)) // < 80ms second window
  await assert.rejects(connectDB())
  assert.equal(calls, 2, 'second cooldown is longer')
  await new Promise((r) => setTimeout(r, 50))
  mode = 'ok'
  await connectDB()
  assert.equal(calls, 3)
})

test('dropped connection (readyState 0) triggers a reconnect; connecting state is awaited', async () => {
  await connectDB()
  state = 0 // e.g. Atlas failover / idle socket closed
  await connectDB()
  assert.equal(calls, 2)
  await connectDB()
  assert.equal(calls, 2)
})

test('connection options suit serverless (small pool, timeouts, no buffering)', () => {
  const o = connectionOptions()
  assert.equal(o.minPoolSize, 0)
  assert.ok((o.maxPoolSize ?? 0) <= 10)
  assert.equal(o.bufferCommands, false)
  for (const k of ['serverSelectionTimeoutMS', 'socketTimeoutMS', 'connectTimeoutMS', 'maxIdleTimeMS', 'waitQueueTimeoutMS'] as const) {
    assert.ok(Number(o[k]) > 0, k)
  }
})

test('redact() removes connection strings and credentials from log text', () => {
  const out = redact('failed mongodb+srv://u:p@host/db?password=x and mongodb://a:b@h:27017')
  assert.ok(!/u:p@|a:b@|password=x/.test(out), out)
})

test('no code outside connect.ts calls mongoose.connect()', async () => {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const hits: string[] = []
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name)
      if (f.isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f.name) && !p.endsWith(path.join('db', 'connect.ts')) && /mongoose\.connect\(/.test(fs.readFileSync(p, 'utf8'))) hits.push(p)
    }
  }
  walk('src')
  walk('scripts')
  assert.deepEqual(hits, [])
})
