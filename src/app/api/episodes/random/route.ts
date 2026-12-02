import { NextResponse } from 'next/server'
import { getRandomEpisodeNumber } from '@/services/catalog'
import { NO_STORE } from '@/lib/http'
import { errorResponse } from '@/lib/api-errors'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

/** GET /api/episodes/random → { episodeNumber } */
export async function GET() {
  try {
    return NextResponse.json({ episodeNumber: await getRandomEpisodeNumber() }, { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'GET /api/episodes/random')
  }
}
