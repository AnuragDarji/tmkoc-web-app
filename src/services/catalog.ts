import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { getCatalog } from '@/lib/data'
import { hasDatabase } from '@/config/server'
import { TAGS } from '@/lib/cache-tags'
import type { Episode, EpisodeQuery } from '@/types'

/**
 * Two cache layers for SHARED catalogue data (never per-visitor data):
 *  1. Next.js data cache (unstable_cache): persists across requests, instances and deployments,
 *     tagged for on-demand invalidation via /api/revalidate, plus a time-based safety expiry.
 *  2. React cache(): de-duplicates identical reads within one render.
 * In JSON mode (no database) reads are already in-memory, so the data cache is skipped.
 * Every read hits MongoDB (or the JSON snapshot) — never the YouTube Data API.
 */
type Tags<A extends unknown[]> = string[] | ((...args: A) => string[])

function shared<A extends unknown[], R>(name: string, fn: (...args: A) => Promise<R>, tags: Tags<A>, revalidate: number) {
  return cache((...args: A): Promise<R> => {
    if (!hasDatabase()) return fn(...args)
    const t = typeof tags === 'function' ? tags(...args) : tags
    return unstable_cache(() => fn(...args), ['catalog-v1', name, ...args.map((a) => JSON.stringify(a))], {
      tags: [TAGS.catalog, ...t],
      revalidate,
    })()
  })
}

const MIN = 60
const HOUR = 3600

export const getStats = shared('stats', () => getCatalog().getStats(), [TAGS.stats, TAGS.episodes], 10 * MIN)
export const getFeatured = shared('featured', () => getCatalog().getFeatured(), [TAGS.episodes], 5 * MIN)
export const getLatest = shared('latest', (limit: number) => getCatalog().getLatest(limit), [TAGS.episodes], 5 * MIN)
export const getClassics = shared('classics', (limit: number) => getCatalog().getClassics(limit), [TAGS.episodes], 6 * HOUR)
export const getPopular = shared('popular', (limit: number) => getCatalog().getPopular(limit), [TAGS.episodes, TAGS.popularity], HOUR)
export const getMostWatched = shared('most-watched', (limit: number) => getCatalog().getMostWatched(limit), [TAGS.popularity], 15 * MIN)
export const getEpisode = shared('episode', (n: number) => getCatalog().getEpisode(n), (n) => [TAGS.episode(n)], HOUR)
export const getAdjacent = shared('adjacent', (n: number) => getCatalog().getAdjacent(n), [TAGS.episodes], HOUR)
export const listStorylines = shared('storylines', () => getCatalog().listStorylines(), [TAGS.storylines], HOUR)
export const getStoryline = shared('storyline', (slug: string) => getCatalog().getStoryline(slug), (s) => [TAGS.storylines, TAGS.storyline(s)], HOUR)
export const getStorylineEpisodes = shared('storyline-episodes', (slug: string) => getCatalog().getStorylineEpisodes(slug), (s) => [TAGS.episodes, TAGS.storyline(s)], HOUR)
export const listCharacters = shared('characters', () => getCatalog().listCharacters(), [TAGS.characters], 6 * HOUR)
export const getCharacter = shared('character', (slug: string) => getCatalog().getCharacter(slug), [TAGS.characters], 6 * HOUR)
export const getCharacters = shared('characters-by-slug', (slugs: string[]) => getCatalog().getCharacters(slugs), [TAGS.characters], 6 * HOUR)

const getRelatedCached = shared(
  'related',
  (n: number, storylineId: string | null, limit: number) => getCatalog().getRelated({ episodeNumber: n, storylineId } as Episode, limit),
  [TAGS.episodes],
  HOUR,
)
export const getRelated = (ep: Episode, limit: number) => getRelatedCached(ep.episodeNumber, ep.storylineId, limit)

const listPublic = shared('list', (q: EpisodeQuery) => getCatalog().listEpisodes(q), [TAGS.episodes, TAGS.popularity], 2 * MIN)

/**
 * Listing/search. Public queries are cached; queries containing the visitor's
 * watched list are personal and always go straight to the database (with projections).
 */
export function listEpisodes(q: EpisodeQuery) {
  const personal = (q.watched?.length ?? 0) > 0 || q.watchedFilter === 'watched' || q.watchedFilter === 'unwatched' || q.sort === 'unwatched'
  if (personal) return getCatalog().listEpisodes(q)
  return listPublic({ ...q, watched: [] })
}

/** Personal or random reads — intentionally uncached. */
export const getEpisodesByNumbers = (numbers: number[]) => getCatalog().getEpisodesByNumbers(numbers)
export const recommend = (watched: number[], limit: number) => getCatalog().recommend(watched, limit)
export const getRandomEpisodeNumber = () => getCatalog().getRandomEpisodeNumber()
