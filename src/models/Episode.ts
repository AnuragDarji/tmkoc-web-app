import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

const videoIdRule = /^[A-Za-z0-9_-]{11}$/

const EpisodeSchema = new Schema(
  {
    episodeNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, default: '', maxlength: 5000 },
    releaseDate: { type: Date, required: true },
    /** seconds */
    duration: { type: Number, default: 0, min: 0 },
    thumbnailUrl: { type: String, default: '' },
    primaryVideoId: { type: String, default: '', validate: (v: string) => !v || videoIdRule.test(v) },
    alternativeVideoIds: {
      type: [String],
      default: [],
      validate: (arr: string[]) => arr.every((v) => videoIdRule.test(v)),
    },
    storylineId: { type: String, default: null },
    characterIds: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    isFeatured: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: true },
    isArchived: { type: Boolean, default: false },
    youtubeViewCount: { type: Number, default: 0 },
    platformPlays: { type: Number, default: 0 },
    source: { type: String, enum: ['youtube', 'manual', 'import', 'demo'], default: 'manual' },
    syncedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'episodes' },
)

EpisodeSchema.index({ episodeNumber: 1 }, { unique: true })
EpisodeSchema.index({ isPublished: 1, isArchived: 1, episodeNumber: -1 })
EpisodeSchema.index({ isPublished: 1, releaseDate: -1 })
EpisodeSchema.index({ isFeatured: 1, episodeNumber: -1 })
EpisodeSchema.index({ storylineId: 1, episodeNumber: 1 })
EpisodeSchema.index({ characterIds: 1, episodeNumber: -1 })
EpisodeSchema.index({ youtubeViewCount: -1 })
EpisodeSchema.index({ platformPlays: -1 })
EpisodeSchema.index({ primaryVideoId: 1 })
EpisodeSchema.index({ title: 'text', description: 'text', tags: 'text' }, { weights: { title: 10, tags: 4, description: 1 } })

EpisodeSchema.plugin(queryTimeout)

export type EpisodeDoc = InferSchemaType<typeof EpisodeSchema>
export const EpisodeModel: Model<EpisodeDoc> =
  (mongoose.models.Episode as Model<EpisodeDoc>) || mongoose.model<EpisodeDoc>('Episode', EpisodeSchema)
