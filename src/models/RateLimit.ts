import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

/** Fixed-window counters shared across serverless instances; expire automatically. */
const RateLimitSchema = new Schema(
  {
    key: { type: String, required: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { collection: 'rate_limits' },
)

RateLimitSchema.index({ key: 1 }, { unique: true })
RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

RateLimitSchema.plugin(queryTimeout)

export type RateLimitDoc = InferSchemaType<typeof RateLimitSchema>
export const RateLimitModel: Model<RateLimitDoc> =
  (mongoose.models.RateLimit as Model<RateLimitDoc>) || mongoose.model<RateLimitDoc>('RateLimit', RateLimitSchema)
