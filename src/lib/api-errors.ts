import 'server-only'
import { NextResponse } from 'next/server'
import { DatabaseNotConfiguredError, DatabaseUnavailableError, redact } from '@/lib/db/connect'

const DB_ERROR_NAMES = new Set([
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoTopologyClosedError',
  'MongoNotConnectedError',
  'MongoWaitQueueTimeoutError',
  'MongoPoolClearedError',
])

export function isDatabaseError(err: unknown): boolean {
  if (err instanceof DatabaseUnavailableError || err instanceof DatabaseNotConfiguredError) return true
  const e = err as { name?: string; code?: number; message?: string }
  if (e?.name && DB_ERROR_NAMES.has(e.name)) return true
  if (e?.code === 50) return true // MaxTimeMSExpired (query timeout)
  return /buffering timed out|bufferCommands|Client must be connected/i.test(e?.message ?? '')
}

/**
 * Converts any thrown error into a safe JSON response.
 * Details (redacted) go to server logs only — never connection strings or stack traces to clients.
 */
export function errorResponse(err: unknown, context: string) {
  const e = err as Error
  if (isDatabaseError(err)) {
    console.error(`[api] ${context}: database unavailable — ${e?.name}: ${redact(e?.message ?? '')}`)
    return NextResponse.json(
      { error: 'The episode database is temporarily unavailable. Please try again shortly.', code: 'DB_UNAVAILABLE' },
      { status: 503, headers: { 'Retry-After': '10', 'Cache-Control': 'no-store' } },
    )
  }
  console.error(`[api] ${context}: ${e?.name}: ${redact(e?.message ?? String(err))}`)
  return NextResponse.json({ error: 'Something went wrong.', code: 'INTERNAL' }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
}
