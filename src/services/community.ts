import 'server-only'
import { hasDatabase, serverConfig } from '@/config/server'
import { anonHashingAvailable } from '@/lib/security/anon'

/** Feature availability, computed server-side. Comments/leaderboard need MongoDB + a hashing secret. */
export function communityStatus() {
  const db = hasDatabase()
  const secret = anonHashingAvailable()
  return {
    comments: serverConfig.commentsEnabled && db && secret,
    leaderboard: serverConfig.leaderboardEnabled && db && secret,
    reason: !db ? 'database-not-configured' : !secret ? 'secret-not-configured' : null,
  }
}
