import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getEpisodesByNumbers } from '@/services/catalog'
import { jsonError, NO_STORE, readJson } from '@/lib/http'
import { errorResponse } from '@/lib/api-errors'

export const maxDuration = 15
const schema = z.object({ numbers: z.array(z.number().int().positive()).max(500) })

/** POST /api/episodes/by-numbers — hydrate LocalStorage lists (watchlist, history) with episode cards. */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(400, 'Expected { numbers: number[] }')
  try {
    return NextResponse.json({ items: await getEpisodesByNumbers(parsed.data.numbers) }, { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'POST /api/episodes/by-numbers')
  }
}
