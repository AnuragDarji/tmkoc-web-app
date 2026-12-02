import { NextResponse, type NextRequest } from 'next/server'
import { communityStatus } from '@/services/community'
import { CommentError, reportComment, viewerFrom } from '@/services/comments'
import { errorResponse } from '@/lib/api-errors'
import { jsonError } from '@/lib/http'

export const maxDuration = 15

export async function POST(req: NextRequest, ctx: RouteContext<'/api/comments/[id]/report'>) {
  if (!communityStatus().comments) return jsonError(503, 'Comments are disabled')
  const { id } = await ctx.params
  try {
    await reportComment(id, viewerFrom(req))
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof CommentError) return jsonError(err.status, err.message)
    return errorResponse(err, 'POST /api/comments/:id/report')
  }
}
