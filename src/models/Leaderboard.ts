import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

/**
 * Leaderboard rows are derived ONLY from server-observed watch sessions
 * (see WatchSession). Browser-reported totals are never written here.
 */
const LeaderboardSchema = new Schema(
  {
    /** HMAC of the browser's anonymous visitor ID (raw ID never stored). */
    anonymousVisitorId: { type: String, required: true },
    displayName: { type: String, default: 'Anonymous Fan', maxlength: 32 },
    avatar: { type: String, default: 'gokuldham' },
    validatedWatchCount: { type: Number, default: 0 },
    /** seconds of server-credited playback */
    totalWatchTime: { type: Number, default: 0 },
    currentStreak: { type: Number, default: 0 },
    longestStreak: { type: Number, default: 0 },
    lastActiveDay: { type: String, default: '' },
    fanLevel: { type: String, default: 'Gokuldham Visitor' },
    /** Opt-in: only listed after the visitor sets a display name. */
    isListed: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'leaderboard' },
)

LeaderboardSchema.index({ anonymousVisitorId: 1 }, { unique: true })
LeaderboardSchema.index({ isListed: 1, validatedWatchCount: -1, totalWatchTime: -1 })

LeaderboardSchema.plugin(queryTimeout)

export type LeaderboardDoc = InferSchemaType<typeof LeaderboardSchema>
export const LeaderboardModel: Model<LeaderboardDoc> =
  (mongoose.models.Leaderboard as Model<LeaderboardDoc>) ||
  mongoose.model<LeaderboardDoc>('Leaderboard', LeaderboardSchema)
