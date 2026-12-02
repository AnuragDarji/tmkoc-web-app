import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import type { Character, Episode, EpisodeQuery, Storyline } from '@/types'
import type { CatalogRepository, CharacterSummary, StorylineSummary } from './repository'
import { filterEpisodes, paginate, parseEpisodeNumberQuery, recommend, sortEpisodes, storylineEpisodeNumbers, toCard } from './query-logic'
import { youtubeThumb } from '@/utils/format'

interface Snapshot {
  episodes: Episode[]
  byNumber: Map<number, Episode>
  sortedAsc: Episode[]
  storylines: Storyline[]
  characters: Character[]
  loadedAt: number
}

const g = globalThis as unknown as { __tmkocSnapshot?: Snapshot }
const DATA_DIR = path.join(process.cwd(), 'data')
const RELOAD_MS = process.env.NODE_ENV === 'production' ? Infinity : 5_000

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8')) as T
  } catch {
    return fallback
  }
}

/** Loads the JSON dataset ONCE per server instance (not on every request). */
function snapshot(): Snapshot {
  const cached = g.__tmkocSnapshot
  if (cached && Date.now() - cached.loadedAt < RELOAD_MS) return cached
  const raw = readJson<{ episodes?: Episode[] } | Episode[]>('episodes.json', [])
  const episodes = (Array.isArray(raw) ? raw : raw.episodes ?? []).filter((e) => e.isPublished !== false)
  const sortedAsc = [...episodes].sort((a, b) => a.episodeNumber - b.episodeNumber)
  const sl = readJson<{ storylines?: Storyline[] } | Storyline[]>('storylines.json', [])
  const ch = readJson<{ characters?: Character[] } | Character[]>('characters.json', [])
  const snap: Snapshot = {
    episodes,
    byNumber: new Map(episodes.map((e) => [e.episodeNumber, e])),
    sortedAsc,
    storylines: Array.isArray(sl) ? sl : sl.storylines ?? [],
    characters: Array.isArray(ch) ? ch : ch.characters ?? [],
    loadedAt: Date.now(),
  }
  g.__tmkocSnapshot = snap
  return snap
}

function summarizeStoryline(s: Storyline, snap: Snapshot): StorylineSummary {
  const nums = storylineEpisodeNumbers(s, snap.episodes)
  const first = snap.byNumber.get(nums[0] ?? s.startEpisode)
  return {
    ...s,
    episodeIds: nums,
    episodeCount: nums.length,
    fallbackCover: first?.thumbnailUrl || youtubeThumb(first?.primaryVideoId ?? ''),
  }
}

function characterEpisodeSet(c: Character, snap: Snapshot): Set<number> {
  const set = new Set(c.relatedEpisodeIds)
  for (const e of snap.episodes) if (e.characterIds.includes(c.slug)) set.add(e.episodeNumber)
  return set
}

export class JsonRepository implements CatalogRepository {
  readonly source = 'json' as const

  async getStats() {
    const snap = snapshot()
    const years = [...new Set(snap.episodes.map((e) => Number(e.releaseDate.slice(0, 4))))].sort((a, b) => b - a)
    return {
      totalEpisodes: snap.episodes.length,
      firstEpisode: snap.sortedAsc[0]?.episodeNumber ?? 0,
      lastEpisode: snap.sortedAsc.at(-1)?.episodeNumber ?? 0,
      years,
      source: this.source,
    }
  }

  async getFeatured() {
    const snap = snapshot()
    const featured = snap.sortedAsc.filter((e) => e.isFeatured)
    return featured.at(-1) ?? snap.sortedAsc.at(-1) ?? null
  }

  async listEpisodes(query: EpisodeQuery) {
    const snap = snapshot()
    const character = query.character ? snap.characters.find((c) => c.slug === query.character) : undefined
    const set = character ? characterEpisodeSet(character, snap) : undefined
    const filtered = filterEpisodes(snap.sortedAsc, query, set)
    let sorted = sortEpisodes(filtered, query)
    // An exact episode-number match is always pinned first.
    const exact = query.q ? parseEpisodeNumberQuery(query.q) : null
    if (exact !== null) {
      const hit = sorted.find((e) => e.episodeNumber === exact)
      if (hit) sorted = [hit, ...sorted.filter((e) => e !== hit)]
    }
    const page = paginate(sorted, query.page, query.limit)
    return { ...page, items: page.items.map(toCard) }
  }

  async getEpisode(n: number) {
    return snapshot().byNumber.get(n) ?? null
  }

  async getAdjacent(n: number) {
    const list = snapshot().sortedAsc
    let prev: Episode | undefined
    let next: Episode | undefined
    for (const e of list) {
      if (e.episodeNumber < n) prev = e
      else if (e.episodeNumber > n) {
        next = e
        break
      }
    }
    return { prev: prev ? toCard(prev) : null, next: next ? toCard(next) : null }
  }

  async getEpisodesByNumbers(numbers: number[]) {
    const map = snapshot().byNumber
    return numbers.map((n) => map.get(n)).filter((e): e is Episode => Boolean(e)).map(toCard)
  }

  async getLatest(limit: number) {
    return snapshot().sortedAsc.slice(-limit).reverse().map(toCard)
  }

  async getClassics(limit: number) {
    return snapshot().sortedAsc.slice(0, limit).map(toCard)
  }

  async getPopular(limit: number) {
    return snapshot()
      .episodes.filter((e) => (e.youtubeViewCount ?? 0) > 0)
      .sort((a, b) => (b.youtubeViewCount ?? 0) - (a.youtubeViewCount ?? 0))
      .slice(0, limit)
      .map(toCard)
  }

  async getMostWatched(limit: number) {
    return snapshot()
      .episodes.filter((e) => (e.platformPlays ?? 0) > 0)
      .sort((a, b) => (b.platformPlays ?? 0) - (a.platformPlays ?? 0))
      .slice(0, limit)
      .map(toCard)
  }

  async getRelated(ep: Episode, limit: number) {
    const snap = snapshot()
    const out: Episode[] = []
    if (ep.storylineId) {
      out.push(...snap.sortedAsc.filter((e) => e.storylineId === ep.storylineId && e.episodeNumber !== ep.episodeNumber))
    }
    if (out.length < limit) {
      const near = snap.sortedAsc
        .filter((e) => e.episodeNumber !== ep.episodeNumber && !out.includes(e))
        .sort((a, b) => Math.abs(a.episodeNumber - ep.episodeNumber) - Math.abs(b.episodeNumber - ep.episodeNumber))
      out.push(...near.slice(0, limit - out.length))
    }
    return out.slice(0, limit).map(toCard)
  }

  async getRandomEpisodeNumber() {
    const list = snapshot().episodes
    if (!list.length) return null
    return list[Math.floor(Math.random() * list.length)].episodeNumber
  }

  async recommend(recentWatched: number[], limit: number) {
    return recommend(snapshot().sortedAsc, recentWatched, limit).map(toCard)
  }

  async listStorylines() {
    const snap = snapshot()
    return snap.storylines.map((s) => summarizeStoryline(s, snap)).sort((a, b) => a.startEpisode - b.startEpisode)
  }

  async getStoryline(slug: string) {
    const snap = snapshot()
    const s = snap.storylines.find((x) => x.slug === slug)
    return s ? summarizeStoryline(s, snap) : null
  }

  async getStorylineEpisodes(slug: string) {
    const s = await this.getStoryline(slug)
    if (!s) return []
    return this.getEpisodesByNumbers(s.episodeIds)
  }

  async listCharacters() {
    const snap = snapshot()
    return snap.characters.map((c) => ({ ...c, episodeCount: characterEpisodeSet(c, snap).size }))
  }

  async getCharacter(slug: string) {
    const snap = snapshot()
    const c = snap.characters.find((x) => x.slug === slug)
    return c ? { ...c, episodeCount: characterEpisodeSet(c, snap).size } : null
  }

  async getCharacters(slugs: string[]): Promise<CharacterSummary[]> {
    const all = await this.listCharacters()
    return slugs.map((s) => all.find((c) => c.slug === s)).filter((c): c is CharacterSummary => Boolean(c))
  }
}
