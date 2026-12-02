import 'server-only'
import mongoose from 'mongoose'
import { connectDB } from '@/lib/db/connect'
import { CommentModel, EpisodeModel } from '@/models'
import { anonHash } from '@/lib/security/anon'
import { rateLimit } from '@/lib/security/rate-limit'
import { serverConfig } from '@/config/server'
import type { CommentDTO } from '@/types'

export class CommentError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

const PAGE_SIZE = 10
const URL_RX = /(https?:\/\/|www\.)\S+/gi

interface ViewerCtx {
  ownerHash: string | null
  visitorHash: string | null
}

export function viewerFrom(req: Request): ViewerCtx {
  const owner = req.headers.get('x-owner-token')
  const visitor = req.headers.get('x-visitor-id')
  const ok = (v: string | null) => (v && /^[A-Za-z0-9_-]{16,128}$/.test(v) ? v : null)
  return {
    ownerHash: ok(owner) ? anonHash(owner as string, 'owner') : null,
    visitorHash: ok(visitor) ? anonHash(visitor as string, 'visitor') : null,
  }
}

export async function listComments(episodeId: number, sort: 'newest' | 'top', page: number, viewer: ViewerCtx) {
  await connectDB()
  const match = { episodeId, isHidden: false }
  const [total, docs] = await Promise.all([
    CommentModel.countDocuments(match),
    CommentModel.aggregate([
      { $match: match },
      { $sort: sort === 'top' ? { likes: -1, createdAt: -1 } : { createdAt: -1 } },
      { $skip: (page - 1) * PAGE_SIZE },
      { $limit: PAGE_SIZE },
      {
        $project: {
          _id: 1,
          episodeId: 1,
          displayName: 1,
          avatar: 1,
          comment: 1,
          likes: 1,
          edited: 1,
          createdAt: 1,
          // Ownership/like state is computed server-side; hashes never leave the database.
          isMine: { $eq: ['$anonymousOwnerTokenHash', viewer.ownerHash ?? '__none__'] },
          likedByMe: { $in: [viewer.visitorHash ?? '__none__', { $ifNull: ['$likedBy', []] }] },
        },
      },
    ]),
  ])
  const items: CommentDTO[] = docs.map((d) => ({
    id: String(d._id),
    episodeId: d.episodeId,
    displayName: d.displayName,
    avatar: d.avatar,
    comment: d.comment,
    likes: d.likes,
    likedByMe: Boolean(d.likedByMe),
    isMine: Boolean(d.isMine),
    edited: Boolean(d.edited),
    createdAt: new Date(d.createdAt).toISOString(),
  }))
  return { items, page, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) }
}

function sanitize(text: string) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n').trim()
}

export async function createComment(
  input: { episodeId: number; displayName: string; avatar: string; comment: string },
  viewer: ViewerCtx,
  ip: string,
) {
  if (!viewer.ownerHash) throw new CommentError('Missing anonymous ownership token', 400)
  await connectDB()
  const ipHash = anonHash(ip, 'ip')
  const [burst, daily, ipBurst] = await Promise.all([
    rateLimit(`c:owner:${viewer.ownerHash}`, 1, 20),
    rateLimit(`c:owner-day:${viewer.ownerHash}`, 30, 86400),
    rateLimit(`c:ip:${ipHash}`, 6, 60),
  ])
  if (!burst.ok || !ipBurst.ok) throw new CommentError('You are commenting too quickly. Please wait a moment.', 429)
  if (!daily.ok) throw new CommentError('Daily comment limit reached.', 429)

  const comment = sanitize(input.comment)
  if ((comment.match(URL_RX) ?? []).length > 1) throw new CommentError('Comments may contain at most one link.', 422)
  if (/(.)\1{14,}/.test(comment)) throw new CommentError('Comment looks like spam.', 422)

  const exists = await EpisodeModel.exists({ episodeNumber: input.episodeId, isPublished: true })
  if (!exists) throw new CommentError('Episode not found', 404)
  const dup = await CommentModel.exists({
    anonymousOwnerTokenHash: viewer.ownerHash,
    comment,
    createdAt: { $gt: new Date(Date.now() - 86_400_000) },
  })
  if (dup) throw new CommentError('You already posted this comment.', 409)

  const doc = await CommentModel.create({
    episodeId: input.episodeId,
    displayName: input.displayName,
    avatar: input.avatar,
    comment,
    anonymousOwnerTokenHash: viewer.ownerHash,
    ipHash,
  })
  return String(doc._id)
}

function oid(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new CommentError('Comment not found', 404)
  return new mongoose.Types.ObjectId(id)
}

export async function editComment(id: string, text: string, viewer: ViewerCtx) {
  if (!viewer.ownerHash) throw new CommentError('Not allowed', 403)
  await connectDB()
  const res = await CommentModel.updateOne(
    { _id: oid(id), anonymousOwnerTokenHash: viewer.ownerHash },
    { $set: { comment: sanitize(text), edited: true } },
  )
  if (!res.matchedCount) throw new CommentError('You can only edit your own comments', 403)
}

export async function deleteComment(id: string, viewer: ViewerCtx) {
  if (!viewer.ownerHash) throw new CommentError('Not allowed', 403)
  await connectDB()
  const res = await CommentModel.deleteOne({ _id: oid(id), anonymousOwnerTokenHash: viewer.ownerHash })
  if (!res.deletedCount) throw new CommentError('You can only delete your own comments', 403)
}

export async function toggleLike(id: string, viewer: ViewerCtx) {
  if (!viewer.visitorHash) throw new CommentError('Missing visitor id', 400)
  await connectDB()
  const limit = await rateLimit(`c:like:${viewer.visitorHash}`, 30, 60)
  if (!limit.ok) throw new CommentError('Too many likes, slow down.', 429)
  const _id = oid(id)
  const liked = await CommentModel.updateOne(
    { _id, likedBy: { $ne: viewer.visitorHash } },
    { $addToSet: { likedBy: viewer.visitorHash }, $inc: { likes: 1 } },
  )
  if (liked.modifiedCount) return { liked: true }
  await CommentModel.updateOne({ _id, likedBy: viewer.visitorHash }, { $pull: { likedBy: viewer.visitorHash }, $inc: { likes: -1 } })
  return { liked: false }
}

export async function reportComment(id: string, viewer: ViewerCtx) {
  if (!viewer.visitorHash) throw new CommentError('Missing visitor id', 400)
  await connectDB()
  const limit = await rateLimit(`c:report:${viewer.visitorHash}`, 10, 3600)
  if (!limit.ok) throw new CommentError('Too many reports.', 429)
  const _id = oid(id)
  await CommentModel.updateOne(
    { _id, reportedBy: { $ne: viewer.visitorHash } },
    { $addToSet: { reportedBy: viewer.visitorHash }, $inc: { reports: 1 } },
  )
  await CommentModel.updateOne({ _id, reports: { $gte: serverConfig.reportHideThreshold } }, { $set: { isHidden: true } })
}
