import { NextResponse } from 'next/server'
import { communityStatus } from '@/services/community'
import { CommentError, createComment, listComments, viewerFrom } from '@/services/comments'
import { commentCreateSchema } from '@/lib/validation/schemas'
import { clientIp } from '@/lib/security/anon'
import { errorResponse } from '@/lib/api-errors'
import { jsonError, NO_STORE, readJson, zodMessage } from '@/lib/http'

export const maxDuration = 15

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  if (!communityStatus().comments) return jsonError(503, 'Comments are disabled', { disabled: true })
  const sp = new URL(req.url).searchParams
  const episodeId = Number(sp.get('episodeId'))
  if (!Number.isInteger(episodeId) || episodeId < 1) return jsonError(400, 'episodeId required')
  const sort = sp.get('sort') === 'top' ? 'top' : 'newest'
  const page = Math.max(1, Math.min(500, Number(sp.get('page')) || 1))
  try {
    return NextResponse.json(await listComments(episodeId, sort, page, viewerFrom(req)), { headers: NO_STORE })
  } catch (err) {
    return errorResponse(err, 'GET /api/comments')
  }
}

export async function POST(req: Request) {
  if (!communityStatus().comments) return jsonError(503, 'Comments are disabled', { disabled: true })
  const parsed = commentCreateSchema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(422, zodMessage(parsed.error))
  if (parsed.data.website) return NextResponse.json({ ok: true }) // honeypot: silently drop bots
  try {
    const id = await createComment(parsed.data, viewerFrom(req), clientIp(req))
    return NextResponse.json({ id }, { status: 201 })
  } catch (err) {
    if (err instanceof CommentError) return jsonError(err.status, err.message)
    return errorResponse(err, 'POST /api/comments')
  }
}
