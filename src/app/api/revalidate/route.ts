import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
import { TAG_PATTERN } from '@/lib/cache-tags'
import { jsonError, NO_STORE, readJson } from '@/lib/http'

const schema = z.object({ tags: z.array(z.string().regex(TAG_PATTERN)).min(1).max(200) })

function authorized(req: Request) {
  const secret = process.env.REVALIDATE_SECRET ?? ''
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (secret.length < 16 || given.length !== secret.length) return false
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))
}

/**
 * POST /api/revalidate  (Authorization: Bearer REVALIDATE_SECRET)  { "tags": ["episodes", "episode:4821"] }
 * Called by the sync/import/admin scripts after they change MongoDB, so cached pages refresh
 * immediately instead of waiting for their time-based expiry. Stale-while-revalidate semantics.
 */
export async function POST(req: Request) {
  if (!authorized(req)) return jsonError(401, 'Unauthorized')
  const parsed = schema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(400, 'Expected { tags: string[] } with known tag names')
  const tags = [...new Set(parsed.data.tags)]
  for (const tag of tags) revalidateTag(tag, 'max')
  return NextResponse.json({ revalidated: tags, at: new Date().toISOString() }, { headers: NO_STORE })
}
