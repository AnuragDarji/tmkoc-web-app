import { NextResponse } from 'next/server'
import { listEpisodes } from '@/services/catalog'
import { episodeQuerySchema } from '@/lib/validation/schemas'
import { jsonError, PUBLIC_CACHE, NO_STORE, readJson, zodMessage } from '@/lib/http'
import { errorResponse } from '@/lib/api-errors'

export const maxDuration = 15

/** GET /api/episodes?q=&year=&storyline=&sort=&page= — public, cached listing. */
export async function GET(req: Request) {
  const parsed = episodeQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams))
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error))
  try {
    return NextResponse.json(await listEpisodes({ ...parsed.data, watched: [] }), { headers: PUBLIC_CACHE })
  } catch (err) {
    return errorResponse(err, 'GET /api/episodes')
  }
}

/**
 * POST /api/episodes — same query plus the visitor's watched episode numbers (from LocalStorage).
 * Personal → never cached.
 */
export async function POST(req: Request) {
  const body = await readJson(req).catch(() => null)
  if (body === null) return jsonError(400, 'Invalid JSON')
  const parsed = episodeQuerySchema.safeParse(body)
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error))
  try {
    return NextResponse.json(await listEpisodes(parsed.data), { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'POST /api/episodes')
  }
}
