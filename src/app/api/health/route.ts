import { NextResponse } from 'next/server'
import { connectionStatus, pingDB } from '@/lib/db/connect'
import { hasDatabase } from '@/config/server'
import { jsonFallbackEnabled } from '@/lib/data'
import { communityStatus } from '@/services/community'
import { getStats } from '@/services/catalog'
import { NO_STORE } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Public health output carries an error category only — never hosts, URIs or raw driver text. */
function errorKind(message: string) {
  if (/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(message)) return 'connection-refused-or-dns'
  if (/timed? ?out|Server selection/i.test(message)) return 'timeout'
  if (/auth|credential|password/i.test(message)) return 'authentication'
  return 'unavailable'
}
export const maxDuration = 10

/**
 * GET /api/health — liveness + database connectivity (real ping with latency).
 * 200 when healthy, 503 when MongoDB is configured but unreachable. Makes zero YouTube API calls.
 * Never returns connection strings or raw driver errors.
 */
export async function GET() {
  const configured = hasDatabase()
  const db = configured ? await pingDB() : null
  let catalog: { source: string; episodes: number } | { error: string }
  try {
    const stats = await getStats()
    catalog = { source: stats.source, episodes: stats.totalEpisodes }
  } catch {
    catalog = { error: 'unavailable' }
  }
  const status = connectionStatus()
  const healthy = !configured || Boolean(db?.ok)
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      database: configured
        ? {
            configured: true,
            reachable: db?.ok ?? false,
            latencyMs: db?.latencyMs,
            state: status.state,
            connectAttempts: status.attempts,
            connectedAt: status.connectedAt,
            lastError: status.lastError ? { at: status.lastError.at, kind: errorKind(status.lastError.message) } : null,
            consecutiveFailures: status.consecutiveFailures,
            retryAfter: status.retryAfter,
            pool: status.pool,
            vercelPoolAttached: status.vercelPoolAttached,
          }
        : { configured: false, mode: 'json-dataset' },
      catalog,
      catalogJsonFallback: jsonFallbackEnabled(),
      features: communityStatus(),
      youtubeDataApiCalls: 0,
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503, headers: NO_STORE },
  )
}
