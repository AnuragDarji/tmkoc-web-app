import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

const StorylineSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    startEpisode: { type: Number, required: true },
    endEpisode: { type: Number, required: true },
    /** Episode numbers (not ObjectIds) — keeps JSON ↔ Mongo round-trips lossless. */
    episodeIds: { type: [Number], default: [] },
    characterIds: { type: [String], default: [] },
    category: { type: String, default: '' },
  },
  { timestamps: true, collection: 'storylines' },
)

StorylineSchema.index({ slug: 1 }, { unique: true })
StorylineSchema.index({ startEpisode: 1 })

StorylineSchema.plugin(queryTimeout)

export type StorylineDoc = InferSchemaType<typeof StorylineSchema>
export const StorylineModel: Model<StorylineDoc> =
  (mongoose.models.Storyline as Model<StorylineDoc>) || mongoose.model<StorylineDoc>('Storyline', StorylineSchema)
