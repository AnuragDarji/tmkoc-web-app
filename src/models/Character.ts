import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'
import { queryTimeout } from './plugins'

const CharacterSchema = new Schema(
  {
    slug: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    aliases: { type: [String], default: [] },
    relatedEpisodeIds: { type: [Number], default: [] },
  },
  { timestamps: true, collection: 'characters' },
)

CharacterSchema.index({ slug: 1 }, { unique: true })

CharacterSchema.plugin(queryTimeout)

export type CharacterDoc = InferSchemaType<typeof CharacterSchema>
export const CharacterModel: Model<CharacterDoc> =
  (mongoose.models.Character as Model<CharacterDoc>) || mongoose.model<CharacterDoc>('Character', CharacterSchema)
