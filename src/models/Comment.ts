import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

const CommentSchema = new Schema(
  {
    episodeId: { type: Number, required: true },
    displayName: { type: String, required: true, maxlength: 32 },
    avatar: { type: String, default: 'gokuldham' },
    /** HMAC-SHA256 of the browser ownership token. The raw token is never stored. */
    anonymousOwnerTokenHash: { type: String, required: true, select: false },
    comment: { type: String, required: true, maxlength: 1000 },
    likes: { type: Number, default: 0 },
    /** Hashed visitor IDs that liked — prevents repeat likes. */
    likedBy: { type: [String], default: [], select: false },
    reportedBy: { type: [String], default: [], select: false },
    reports: { type: Number, default: 0 },
    isHidden: { type: Boolean, default: false },
    edited: { type: Boolean, default: false },
    /** Hashed client IP (rate limiting / abuse investigation). */
    ipHash: { type: String, default: '', select: false },
  },
  { timestamps: true, collection: 'comments' },
)

CommentSchema.index({ episodeId: 1, isHidden: 1, createdAt: -1 })
CommentSchema.index({ episodeId: 1, isHidden: 1, likes: -1, createdAt: -1 })
CommentSchema.index({ anonymousOwnerTokenHash: 1, createdAt: -1 })

CommentSchema.plugin(queryTimeout)

export type CommentDoc = InferSchemaType<typeof CommentSchema>
export const CommentModel: Model<CommentDoc> =
  (mongoose.models.Comment as Model<CommentDoc>) || mongoose.model<CommentDoc>('Comment', CommentSchema)
