import { NextResponse } from 'next/server'
import { communityStatus } from '@/services/community'
import { getLeaderboard } from '@/services/leaderboard'
import { anonId } from '@/lib/validation/schemas'
import { errorResponse } from '@/lib/api-errors'
import { NO_STORE } from '@/lib/http'

export const maxDuration = 15

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!communityStatus().leaderboard) return NextResponse.json({ disabled: true, entries: [], me: null }, { headers: NO_STORE })
  const v = new URL(req.url).searchParams.get('visitorId')
  const visitorId = v && anonId.safeParse(v).success ? v : null
  try {
    return NextResponse.json(await getLeaderboard(visitorId), { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'GET /api/leaderboard')
  }
}
