import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

/** One row per (visitor, episode). Credit grows only with real elapsed server time. */
const WatchSessionSchema = new Schema(
  {
    visitorHash: { type: String, required: true },
    episodeNumber: { type: Number, required: true },
    creditedSeconds: { type: Number, default: 0 },
    lastBeatAt: { type: Date, required: true },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'watch_sessions' },
)

WatchSessionSchema.index({ visitorHash: 1, episodeNumber: 1 }, { unique: true })
WatchSessionSchema.index({ visitorHash: 1, lastBeatAt: -1 })

WatchSessionSchema.plugin(queryTimeout)

export type WatchSessionDoc = InferSchemaType<typeof WatchSessionSchema>
export const WatchSessionModel: Model<WatchSessionDoc> =
  (mongoose.models.WatchSession as Model<WatchSessionDoc>) ||
  mongoose.model<WatchSessionDoc>('WatchSession', WatchSessionSchema)
