import { NextResponse } from 'next/server'
import { z } from 'zod'
import { recommend } from '@/services/catalog'
import { jsonError, NO_STORE, readJson } from '@/lib/http'
import { errorResponse } from '@/lib/api-errors'

export const maxDuration = 15
const schema = z.object({
  watched: z.array(z.number().int().positive()).max(2000),
  limit: z.number().int().min(1).max(24).default(12),
})

/** POST /api/episodes/recommend — personal recommendations from local history (never cached). */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(400, 'Expected { watched: number[] }')
  try {
    return NextResponse.json({ items: await recommend(parsed.data.watched, parsed.data.limit) }, { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'POST /api/episodes/recommend')
  }
}
