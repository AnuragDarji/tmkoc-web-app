/**
 * Pure MongoDB pipeline builders (no I/O) — shared by the Mongo repository and unit tests.
 * Mirrors the semantics of query-logic.ts used by the JSON repository.
 */
import type { PipelineStage } from 'mongoose'
import type { EpisodeQuery } from '@/types'
import { escapeRegex, SHUFFLE_PRIME, shuffleMultiplier } from '@/utils/format'
import { parseEpisodeNumberQuery } from './query-logic'

export const PUBLISHED = { isPublished: true, isArchived: { $ne: true } }

export const CARD_PROJECTION = {
  _id: 0,
  episodeNumber: 1,
  title: 1,
  releaseDate: 1,
  duration: 1,
  thumbnailUrl: 1,
  primaryVideoId: 1,
  storylineId: 1,
  description: { $substrCP: ['$description', 0, 220] },
} as const

type Raw = Record<string, unknown>

/** Builds the filter + sort + $facet pagination pipeline for episode discovery. */
export function buildEpisodeListPipeline(query: EpisodeQuery & { page: number; limit: number }, characterRelated: number[] = []): PipelineStage[] {
  const and: Raw[] = [PUBLISHED]
  const exact = query.q ? parseEpisodeNumberQuery(query.q) : null
  if (query.q) {
    const rx = { $regex: escapeRegex(query.q), $options: 'i' }
    and.push({ $or: [...(exact !== null ? [{ episodeNumber: exact }] : []), { title: rx }, { tags: rx }] })
  }
  if (query.year) {
    and.push({ releaseDate: { $gte: new Date(`${query.year}-01-01T00:00:00Z`), $lt: new Date(`${query.year + 1}-01-01T00:00:00Z`) } })
  }
  if (query.from || query.to) {
    and.push({ episodeNumber: { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) } })
  }
  if (query.storyline) and.push({ storylineId: query.storyline })
  if (query.character) and.push({ $or: [{ characterIds: query.character }, { episodeNumber: { $in: characterRelated } }] })
  const watched = query.watched ?? []
  if (query.watchedFilter === 'watched') and.push({ episodeNumber: { $in: watched } })
  if (query.watchedFilter === 'unwatched') and.push({ episodeNumber: { $nin: watched } })

  const pipeline: PipelineStage[] = [{ $match: { $and: and } }]
  // Pin an exact episode-number match first, whatever the sort.
  pipeline.push({ $addFields: { __exact: exact !== null ? { $cond: [{ $eq: ['$episodeNumber', exact] }, 1, 0] } : 0 } })
  switch (query.sort) {
    case 'oldest':
      pipeline.push({ $sort: { __exact: -1, episodeNumber: 1 } })
      break
    case 'longest':
      pipeline.push({ $sort: { __exact: -1, duration: -1, episodeNumber: -1 } })
      break
    case 'most-watched':
      pipeline.push({ $sort: { __exact: -1, platformPlays: -1, youtubeViewCount: -1, episodeNumber: -1 } })
      break
    case 'unwatched':
      pipeline.push(
        { $addFields: { __w: { $cond: [{ $in: ['$episodeNumber', watched] }, 1, 0] } } },
        { $sort: { __exact: -1, __w: 1, episodeNumber: -1 } },
      )
      break
    case 'shuffle':
      pipeline.push(
        { $addFields: { __k: { $mod: [{ $multiply: ['$episodeNumber', shuffleMultiplier(query.seed ?? 1)] }, SHUFFLE_PRIME] } } },
        { $sort: { __exact: -1, __k: 1 } },
      )
      break
    default:
      pipeline.push({ $sort: { __exact: -1, episodeNumber: -1 } })
  }
  pipeline.push({
    $facet: {
      items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }, { $project: CARD_PROJECTION }],
      total: [{ $count: 'n' }],
    },
  })
  return pipeline
}
