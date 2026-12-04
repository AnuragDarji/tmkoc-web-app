/**
 * Pure, framework-free catalogue logic used by the JSON repository, scripts and tests.
 * The MongoDB repository mirrors these semantics with aggregation pipelines.
 */
import type { Episode, EpisodeCard, EpisodeQuery, Paginated, Storyline } from '@/types'
import { shuffleKey } from '@/utils/format'

export function toCard(ep: Episode): EpisodeCard {
  return {
    episodeNumber: ep.episodeNumber,
    title: ep.title,
    releaseDate: ep.releaseDate,
    duration: ep.duration,
    thumbnailUrl: ep.thumbnailUrl,
    primaryVideoId: ep.primaryVideoId,
    storylineId: ep.storylineId,
    description: ep.description.slice(0, 220),
  }
}

/** "123", "ep 123", "episode #123", "#123" → 123 */
export function parseEpisodeNumberQuery(q: string): number | null {
  const m = /^(?:ep(?:isode)?\.?\s*)?#?\s*(\d{1,5})$/i.exec(q.trim())
  return m ? Number(m[1]) : null
}

export function matchesText(ep: Episode, q: string): boolean {
  const needle = q.toLowerCase()
  return (
    ep.title.toLowerCase().includes(needle) ||
    ep.tags.some((t) => t.toLowerCase().includes(needle)) ||
    String(ep.episodeNumber) === needle
  )
}

export function filterEpisodes(
  all: Episode[],
  query: EpisodeQuery,
  characterEpisodeSet?: Set<number>,
): Episode[] {
  const watched = new Set(query.watched ?? [])
  const num = query.q ? parseEpisodeNumberQuery(query.q) : null
  return all.filter((ep) => {
    if (!ep.isPublished) return false
    if (query.q) {
      if (num !== null) {
        if (ep.episodeNumber !== num && !matchesText(ep, query.q)) return false
      } else if (!matchesText(ep, query.q)) return false
    }
    if (query.from && ep.episodeNumber < query.from) return false
    if (query.to && ep.episodeNumber > query.to) return false
    if (query.year && !ep.releaseDate.startsWith(String(query.year))) return false
    if (query.storyline && ep.storylineId !== query.storyline) return false
    if (query.character) {
      const linked = ep.characterIds.includes(query.character) || characterEpisodeSet?.has(ep.episodeNumber)
      if (!linked) return false
    }
    if (query.watchedFilter === 'watched' && !watched.has(ep.episodeNumber)) return false
    if (query.watchedFilter === 'unwatched' && watched.has(ep.episodeNumber)) return false
    return true
  })
}

export function sortEpisodes(list: Episode[], query: EpisodeQuery): Episode[] {
  const watched = new Set(query.watched ?? [])
  const arr = [...list]
  const byNewest = (a: Episode, b: Episode) => b.episodeNumber - a.episodeNumber
  switch (query.sort) {
    case 'oldest':
      return arr.sort((a, b) => a.episodeNumber - b.episodeNumber)
    case 'unwatched':
      return arr.sort(
        (a, b) => Number(watched.has(a.episodeNumber)) - Number(watched.has(b.episodeNumber)) || byNewest(a, b),
      )
    case 'most-watched':
      return arr.sort(
        (a, b) =>
          (b.platformPlays ?? 0) - (a.platformPlays ?? 0) ||
          (b.youtubeViewCount ?? 0) - (a.youtubeViewCount ?? 0) ||
          byNewest(a, b),
      )
    case 'longest':
      return arr.sort((a, b) => b.duration - a.duration || byNewest(a, b))
    case 'shuffle': {
      const seed = query.seed ?? 1
      return arr.sort((a, b) => shuffleKey(a.episodeNumber, seed) - shuffleKey(b.episodeNumber, seed))
    }
    case 'newest':
    default:
      return arr.sort(byNewest)
  }
}

export function paginate<T>(items: T[], page = 1, limit = 24): Paginated<T> {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const safePage = Math.min(Math.max(1, page), totalPages)
  return {
    items: items.slice((safePage - 1) * limit, safePage * limit),
    page: safePage,
    limit,
    total,
    totalPages,
  }
}

/** Chronological, de-duplicated episode list for a storyline (independent of global sorting). */
export function storylineEpisodeNumbers(s: Storyline, all: Episode[]): number[] {
  const set = new Set<number>(s.episodeIds)
  for (const ep of all) if (ep.storylineId === s.slug) set.add(ep.episodeNumber)
  return [...set].sort((a, b) => a - b)
}

/**
 * Recommendations from local history: next unwatched episode after recent ones,
 * then unwatched episodes from the same storylines, then popular unwatched.
 */
export function recommend(all: Episode[], recentWatched: number[], limit = 12): Episode[] {
  const published = all.filter((e) => e.isPublished)
  const byNumber = new Map(published.map((e) => [e.episodeNumber, e]))
  const watched = new Set(recentWatched)
  const out: Episode[] = []
  const seen = new Set<number>()
  const push = (e?: Episode) => {
    if (!e || watched.has(e.episodeNumber) || seen.has(e.episodeNumber) || out.length >= limit) return
    seen.add(e.episodeNumber)
    out.push(e)
  }
  for (const n of recentWatched.slice(0, 6)) {
    for (let k = 1; k <= 3; k++) {
      const next = byNumber.get(n + k)
      if (next && !watched.has(next.episodeNumber)) {
        push(next)
        break
      }
    }
  }
  const arcs = new Set(recentWatched.map((n) => byNumber.get(n)?.storylineId).filter(Boolean) as string[])
  for (const e of published.filter((p) => p.storylineId && arcs.has(p.storylineId)).sort((a, b) => a.episodeNumber - b.episodeNumber))
    push(e)
  const popular = [...published].sort(
    (a, b) => (b.platformPlays ?? 0) + (b.youtubeViewCount ?? 0) - ((a.platformPlays ?? 0) + (a.youtubeViewCount ?? 0)),
  )
  for (const e of popular) push(e)
  return out
}
