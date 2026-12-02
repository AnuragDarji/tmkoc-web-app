/** MongoDB helpers for CLI scripts (no 'server-only' import so tsx can load them). */
import type { Character, Episode, Storyline } from '../../src/types'
import { CharacterModel, EpisodeModel, StorylineModel } from '../../src/models'

export function hasMongo() {
  return Boolean(process.env.MONGODB_URI)
}

import { connectDB, disconnectDB } from '../../src/lib/db/connect'

/** Scripts share the app's single connection utility (same pool/timeout settings). */
export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set (see .env.example)')
  return connectDB()
}

/** CLI processes exit afterwards, so closing here is correct (web requests never do this). */
export async function disconnect() {
  await disconnectDB()
}

export async function ensureIndexes() {
  const models = await import('../../src/models')
  const results: string[] = []
  for (const [name, model] of Object.entries(models)) {
    await (model as typeof EpisodeModel).syncIndexes()
    results.push(name)
  }
  return results
}

export function episodeToDb(ep: Episode) {
  return {
    ...ep,
    releaseDate: new Date(`${ep.releaseDate}T00:00:00Z`),
    syncedAt: ep.syncedAt ? new Date(ep.syncedAt) : null,
    createdAt: undefined,
    updatedAt: undefined,
  }
}

/** Bulk upsert episodes keyed by episodeNumber (never touches platformPlays). */
export async function upsertEpisodes(list: Episode[], batchSize = 500) {
  let upserted = 0
  let modified = 0
  for (let i = 0; i < list.length; i += batchSize) {
    const ops = list.slice(i, i + batchSize).map((ep) => {
      const doc = episodeToDb(ep) as Record<string, unknown>
      delete doc.platformPlays
      delete doc.createdAt
      delete doc.updatedAt
      return { updateOne: { filter: { episodeNumber: ep.episodeNumber }, update: { $set: doc }, upsert: true } }
    })
    const res = await EpisodeModel.bulkWrite(ops, { ordered: false })
    upserted += res.upsertedCount
    modified += res.modifiedCount
  }
  return { upserted, modified }
}

export async function upsertStorylines(list: Storyline[]) {
  if (!list.length) return 0
  const res = await StorylineModel.bulkWrite(
    list.map((s) => ({ updateOne: { filter: { slug: s.slug }, update: { $set: s }, upsert: true } })),
  )
  return res.upsertedCount + res.modifiedCount
}

export async function upsertCharacters(list: Character[]) {
  if (!list.length) return 0
  const res = await CharacterModel.bulkWrite(
    list.map((c) => ({ updateOne: { filter: { slug: c.slug }, update: { $set: c }, upsert: true } })),
  )
  return res.upsertedCount + res.modifiedCount
}

export async function exportAll() {
  const [eps, sls, chs] = await Promise.all([
    EpisodeModel.find({}).sort({ episodeNumber: 1 }).lean(),
    StorylineModel.find({}).sort({ startEpisode: 1 }).lean(),
    CharacterModel.find({}).sort({ name: 1 }).lean(),
  ])
  const episodes: Episode[] = eps.map((d) => {
    const { _id, __v, ...rest } = d as Record<string, unknown>
    void _id
    void __v
    return {
      ...(rest as unknown as Episode),
      releaseDate: new Date(rest.releaseDate as Date).toISOString().slice(0, 10),
      syncedAt: rest.syncedAt ? new Date(rest.syncedAt as Date).toISOString() : null,
      createdAt: rest.createdAt ? new Date(rest.createdAt as Date).toISOString() : undefined,
      updatedAt: rest.updatedAt ? new Date(rest.updatedAt as Date).toISOString() : undefined,
    }
  })
  const clean = <T,>(docs: unknown[]) =>
    docs.map((d) => {
      const { _id, __v, createdAt, updatedAt, ...rest } = d as Record<string, unknown>
      void _id
      void __v
      void createdAt
      void updatedAt
      return rest as T
    })
  return { episodes, storylines: clean<Storyline>(sls), characters: clean<Character>(chs) }
}
