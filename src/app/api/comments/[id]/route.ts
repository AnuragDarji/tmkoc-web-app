import { NextResponse, type NextRequest } from 'next/server'
import { communityStatus } from '@/services/community'
import { CommentError, deleteComment, editComment, viewerFrom } from '@/services/comments'
import { commentEditSchema } from '@/lib/validation/schemas'
import { errorResponse } from '@/lib/api-errors'
import { jsonError, readJson, zodMessage } from '@/lib/http'

export const maxDuration = 15

export async function PATCH(req: NextRequest, ctx: RouteContext<'/api/comments/[id]'>) {
  if (!communityStatus().comments) return jsonError(503, 'Comments are disabled')
  const { id } = await ctx.params
  const parsed = commentEditSchema.safeParse(await readJson(req).catch(() => null))
  if (!parsed.success) return jsonError(422, zodMessage(parsed.error))
  try {
    await editComment(id, parsed.data.comment, viewerFrom(req))
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof CommentError) return jsonError(err.status, err.message)
    return errorResponse(err, 'PATCH /api/comments/:id')
  }
}

export async function DELETE(req: NextRequest, ctx: RouteContext<'/api/comments/[id]'>) {
  if (!communityStatus().comments) return jsonError(503, 'Comments are disabled')
  const { id } = await ctx.params
  try {
    await deleteComment(id, viewerFrom(req))
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof CommentError) return jsonError(err.status, err.message)
    return errorResponse(err, 'DELETE /api/comments/:id')
  }
}
