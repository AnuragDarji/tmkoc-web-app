import { NextResponse } from 'next/server'
import { communityStatus } from '@/services/community'
import { HeartbeatError, recordHeartbeat } from '@/services/leaderboard'
import { heartbeatSchema } from '@/lib/validation/schemas'
import { clientIp } from '@/lib/security/anon'
import { errorResponse } from '@/lib/api-errors'
import { jsonError, readJson } from '@/lib/http'

/** POST /api/watch/heartbeat — server-observed playback for verified stats. */
export const maxDuration = 15

export async function POST(req: Request) {
  if (!communityStatus().leaderboard) return NextResponse.json({ disabled: true }, { status: 202 })
  const parsed = heartbeatSchema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(400, 'Invalid heartbeat')
  try {
    return NextResponse.json(await recordHeartbeat(parsed.data, clientIp(req)))
  } catch (err) {
    if (err instanceof HeartbeatError) return jsonError(err.status, err.message)
    return errorResponse(err, 'POST /api/watch/heartbeat')
  }
}
