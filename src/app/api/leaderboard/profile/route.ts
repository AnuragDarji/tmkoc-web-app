import { NextResponse } from 'next/server'
import { communityStatus } from '@/services/community'
import { HeartbeatError, setLeaderboardProfile } from '@/services/leaderboard'
import { leaderboardProfileSchema } from '@/lib/validation/schemas'
import { clientIp } from '@/lib/security/anon'
import { errorResponse } from '@/lib/api-errors'
import { jsonError, readJson, zodMessage } from '@/lib/http'

/** POST /api/leaderboard/profile — opt in with a display name/avatar (cosmetic only, no stats accepted). */
export const maxDuration = 15

export async function POST(req: Request) {
  if (!communityStatus().leaderboard) return jsonError(503, 'Leaderboard disabled')
  const parsed = leaderboardProfileSchema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(422, zodMessage(parsed.error))
  try {
    await setLeaderboardProfile(parsed.data, clientIp(req))
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof HeartbeatError) return jsonError(err.status, err.message)
    return errorResponse(err, 'POST /api/leaderboard/profile')
  }
}
