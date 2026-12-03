import 'server-only'
import { connectDB } from '@/lib/db/connect'
import { CharacterModel, EpisodeModel, StorylineModel } from '@/models'
import type { Character, Episode, EpisodeCard, EpisodeQuery, Storyline } from '@/types'
import type { CatalogRepository, CharacterSummary, StorylineSummary } from './repository'
import { buildEpisodeListPipeline, PUBLISHED } from './mongo-pipelines'
import { JsonRepository } from './json-repository'
import { youtubeThumb } from '@/utils/format'

const jsonFallback = new JsonRepository()

/** Same fields for find() (string form keeps Mongoose projection typing happy). */
const CARD_FIELDS = '-_id episodeNumber title releaseDate duration thumbnailUrl primaryVideoId storylineId description'

type Raw = Record<string, unknown>

const iso = (d: unknown): string => {
  if (!d) return ''
  const date = d instanceof Date ? d : new Date(String(d))
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

function toEpisode(doc: Raw): Episode {
  return {
    episodeNumber: Number(doc.episodeNumber),
    title: String(doc.title ?? ''),
    description: String(doc.description ?? ''),
    releaseDate: iso(doc.releaseDate),
    duration: Number(doc.duration ?? 0),
    thumbnailUrl: String(doc.thumbnailUrl ?? ''),
    primaryVideoId: String(doc.primaryVideoId ?? ''),
    alternativeVideoIds: (doc.alternativeVideoIds as string[]) ?? [],
    storylineId: (doc.storylineId as string) ?? null,
    characterIds: (doc.characterIds as string[]) ?? [],
    tags: (doc.tags as string[]) ?? [],
    isFeatured: Boolean(doc.isFeatured),
    isPublished: doc.isPublished !== false,
    youtubeViewCount: Number(doc.youtubeViewCount ?? 0),
    platformPlays: Number(doc.platformPlays ?? 0),
    source: doc.source as Episode['source'],
    syncedAt: doc.syncedAt ? new Date(doc.syncedAt as string).toISOString() : null,
  }
}

function toCard(doc: Raw): EpisodeCard {
  return {
    episodeNumber: Number(doc.episodeNumber),
    title: String(doc.title ?? ''),
    releaseDate: iso(doc.releaseDate),
    duration: Number(doc.duration ?? 0),
    thumbnailUrl: String(doc.thumbnailUrl ?? ''),
    primaryVideoId: String(doc.primaryVideoId ?? ''),
    storylineId: (doc.storylineId as string) ?? null,
    description: String(doc.description ?? '').slice(0, 220),
  }
}

function toStoryline(doc: Raw): Storyline {
  return {
    slug: String(doc.slug),
    title: String(doc.title),
    description: String(doc.description ?? ''),
    coverImage: String(doc.coverImage ?? ''),
    startEpisode: Number(doc.startEpisode),
    endEpisode: Number(doc.endEpisode),
    episodeIds: ((doc.episodeIds as number[]) ?? []).map(Number),
    characterIds: (doc.characterIds as string[]) ?? [],
    category: (doc.category as string) || undefined,
  }
}

function toCharacter(doc: Raw): Character {
  return {
    slug: String(doc.slug),
    name: String(doc.name),
    description: String(doc.description ?? ''),
    imageUrl: String(doc.imageUrl ?? ''),
    aliases: (doc.aliases as string[]) ?? [],
    relatedEpisodeIds: ((doc.relatedEpisodeIds as number[]) ?? []).map(Number),
  }
}

export class MongoRepository implements CatalogRepository {
  readonly source = 'mongodb' as const

  private async db() {
    await connectDB()
  }

  async getStats() {
    await this.db()
    const [agg] = await EpisodeModel.aggregate<{ total: number; first: number; last: number; years: number[] }>([
      { $match: PUBLISHED },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          first: { $min: '$episodeNumber' },
          last: { $max: '$episodeNumber' },
          years: { $addToSet: { $year: '$releaseDate' } },
        },
      },
    ])
    return {
      totalEpisodes: agg?.total ?? 0,
      firstEpisode: agg?.first ?? 0,
      lastEpisode: agg?.last ?? 0,
      years: (agg?.years ?? []).sort((a, b) => b - a),
      source: this.source,
    }
  }

  async getFeatured() {
    await this.db()
    const doc =
      (await EpisodeModel.findOne({ ...PUBLISHED, isFeatured: true }).sort({ episodeNumber: -1 }).lean()) ??
      (await EpisodeModel.findOne(PUBLISHED).sort({ episodeNumber: -1 }).lean())
    return doc ? toEpisode(doc as Raw) : null
  }

  async listEpisodes(query: EpisodeQuery) {
    await this.db()
    const page = Math.max(1, query.page ?? 1)
    const limit = Math.min(60, Math.max(1, query.limit ?? 24))
    let related: number[] = []
    if (query.character) {
      const charDoc = await CharacterModel.findOne({ slug: query.character }, { relatedEpisodeIds: 1 }).lean()
      related = charDoc?.relatedEpisodeIds ?? (await jsonFallback.getCharacter(query.character))?.relatedEpisodeIds ?? []
    }
    const pipeline = buildEpisodeListPipeline({ ...query, page, limit }, related)
    const [res] = await EpisodeModel.aggregate<{ items: Raw[]; total: { n: number }[] }>(pipeline).allowDiskUse(true)
    const total = res?.total[0]?.n ?? 0
    return {
      items: (res?.items ?? []).map(toCard),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    }
  }

  async getEpisode(n: number) {
    await this.db()
    const doc = await EpisodeModel.findOne({ ...PUBLISHED, episodeNumber: n }).lean()
    return doc ? toEpisode(doc as Raw) : null
  }

  async getAdjacent(n: number) {
    await this.db()
    const [prev, next] = await Promise.all([
      EpisodeModel.findOne({ ...PUBLISHED, episodeNumber: { $lt: n } }, CARD_FIELDS).sort({ episodeNumber: -1 }).lean(),
      EpisodeModel.findOne({ ...PUBLISHED, episodeNumber: { $gt: n } }, CARD_FIELDS).sort({ episodeNumber: 1 }).lean(),
    ])
    return { prev: prev ? toCard(prev as Raw) : null, next: next ? toCard(next as Raw) : null }
  }

  async getEpisodesByNumbers(numbers: number[]) {
    if (!numbers.length) return []
    await this.db()
    const docs = await EpisodeModel.find({ ...PUBLISHED, episodeNumber: { $in: numbers.slice(0, 500) } }, CARD_FIELDS).lean()
    const map = new Map(docs.map((d) => [Number((d as Raw).episodeNumber), toCard(d as Raw)]))
    return numbers.map((n) => map.get(n)).filter((e): e is EpisodeCard => Boolean(e))
  }

  private async cards(filter: Raw, sort: Record<string, 1 | -1>, limit: number) {
    await this.db()
    const docs = await EpisodeModel.find({ ...PUBLISHED, ...filter }, CARD_FIELDS).sort(sort).limit(limit).lean()
    return docs.map((d) => toCard(d as Raw))
  }

  getLatest(limit: number) {
    return this.cards({}, { episodeNumber: -1 }, limit)
  }
  getClassics(limit: number) {
    return this.cards({}, { episodeNumber: 1 }, limit)
  }
  getPopular(limit: number) {
    return this.cards({ youtubeViewCount: { $gt: 0 } }, { youtubeViewCount: -1 }, limit)
  }
  getMostWatched(limit: number) {
    return this.cards({ platformPlays: { $gt: 0 } }, { platformPlays: -1 }, limit)
  }

  async getRelated(ep: Episode, limit: number) {
    const sameArc = ep.storylineId
      ? await this.cards({ storylineId: ep.storylineId, episodeNumber: { $ne: ep.episodeNumber } }, { episodeNumber: 1 }, limit)
      : []
    if (sameArc.length >= limit) return sameArc
    const remaining = limit - sameArc.length
    const exclude = [ep.episodeNumber, ...sameArc.map((c) => c.episodeNumber)]
    const [before, after] = await Promise.all([
      this.cards({ episodeNumber: { $lt: ep.episodeNumber, $nin: exclude } }, { episodeNumber: -1 }, remaining),
      this.cards({ episodeNumber: { $gt: ep.episodeNumber, $nin: exclude } }, { episodeNumber: 1 }, remaining),
    ])
    const near = [...after, ...before]
      .sort((a, b) => Math.abs(a.episodeNumber - ep.episodeNumber) - Math.abs(b.episodeNumber - ep.episodeNumber))
      .slice(0, remaining)
    return [...sameArc, ...near]
  }

  async getRandomEpisodeNumber() {
    await this.db()
    const [doc] = await EpisodeModel.aggregate<{ episodeNumber: number }>([
      { $match: PUBLISHED },
      { $sample: { size: 1 } },
      { $project: { _id: 0, episodeNumber: 1 } },
    ])
    return doc?.episodeNumber ?? null
  }

  async recommend(recentWatched: number[], limit: number) {
    await this.db()
    const watched = new Set(recentWatched)
    const out: EpisodeCard[] = []
    const seen = new Set<number>()
    const push = (cards: EpisodeCard[]) => {
      for (const c of cards) {
        if (out.length >= limit) return
        if (watched.has(c.episodeNumber) || seen.has(c.episodeNumber)) continue
        seen.add(c.episodeNumber)
        out.push(c)
      }
    }
    const nextCandidates = recentWatched.slice(0, 6).flatMap((n) => [n + 1, n + 2, n + 3])
    const next = await this.getEpisodesByNumbers(nextCandidates.filter((n) => !watched.has(n)))
    const firstPerSource = recentWatched.slice(0, 6).map((n) => next.find((c) => c.episodeNumber > n && c.episodeNumber <= n + 3))
    push(firstPerSource.filter((c): c is EpisodeCard => Boolean(c)))
    const recentDocs = await EpisodeModel.find({ episodeNumber: { $in: recentWatched.slice(0, 20) } }, { storylineId: 1 }).lean()
    const arcs = [...new Set(recentDocs.map((d) => d.storylineId).filter(Boolean))] as string[]
    if (arcs.length) push(await this.cards({ storylineId: { $in: arcs }, episodeNumber: { $nin: [...watched] } }, { episodeNumber: 1 }, limit * 2))
    if (out.length < limit) push(await this.cards({ episodeNumber: { $nin: [...watched] } }, { platformPlays: -1, youtubeViewCount: -1, episodeNumber: -1 }, limit * 2))
    return out
  }

  private async summarize(stories: Storyline[]): Promise<StorylineSummary[]> {
    if (!stories.length) return []
    const slugs = stories.map((s) => s.slug)
    const linked = await EpisodeModel.aggregate<{ _id: string; nums: number[] }>([
      { $match: { ...PUBLISHED, storylineId: { $in: slugs } } },
      { $group: { _id: '$storylineId', nums: { $push: '$episodeNumber' } } },
    ])
    const byArc = new Map(linked.map((l) => [l._id, l.nums]))
    const merged = stories.map((s) => ({
      ...s,
      episodeIds: [...new Set([...s.episodeIds, ...(byArc.get(s.slug) ?? [])])].sort((a, b) => a - b),
    }))
    const firstNums = merged.map((s) => s.episodeIds[0] ?? s.startEpisode)
    const firsts = await EpisodeModel.find(
      { episodeNumber: { $in: firstNums } },
      { episodeNumber: 1, thumbnailUrl: 1, primaryVideoId: 1 },
    ).lean()
    const thumbs = new Map(firsts.map((f) => [f.episodeNumber, f.thumbnailUrl || youtubeThumb(f.primaryVideoId ?? '')]))
    return merged.map((s, i) => ({ ...s, episodeCount: s.episodeIds.length, fallbackCover: thumbs.get(firstNums[i]) ?? '' }))
  }

  async listStorylines() {
    await this.db()
    const docs = await StorylineModel.find({}).sort({ startEpisode: 1 }).lean()
    return this.summarize(docs.map((d) => toStoryline(d as Raw)))
  }

  async getStoryline(slug: string) {
    await this.db()
    const doc = await StorylineModel.findOne({ slug }).lean()
    if (!doc) return null
    const [s] = await this.summarize([toStoryline(doc as Raw)])
    return s
  }

  async getStorylineEpisodes(slug: string) {
    const s = await this.getStoryline(slug)
    return s ? this.getEpisodesByNumbers(s.episodeIds) : []
  }

  private async withCounts(chars: Character[]): Promise<CharacterSummary[]> {
    if (!chars.length) return []
    const counts = await EpisodeModel.aggregate<{ _id: string; n: number }>([
      { $match: { ...PUBLISHED, characterIds: { $in: chars.map((c) => c.slug) } } },
      { $unwind: '$characterIds' },
      { $group: { _id: '$characterIds', n: { $sum: 1 } } },
    ])
    const map = new Map(counts.map((c) => [c._id, c.n]))
    return chars.map((c) => ({ ...c, episodeCount: Math.max(map.get(c.slug) ?? 0, c.relatedEpisodeIds.length) }))
  }

  async listCharacters() {
    await this.db()
    const docs = await CharacterModel.find({}).sort({ name: 1 }).lean()
    const chars = docs.length ? docs.map((d) => toCharacter(d as Raw)) : await jsonFallback.listCharacters()
    return this.withCounts(chars)
  }

  async getCharacter(slug: string) {
    await this.db()
    const doc = await CharacterModel.findOne({ slug }).lean()
    const char = doc ? toCharacter(doc as Raw) : await jsonFallback.getCharacter(slug)
    if (!char) return null
    const [c] = await this.withCounts([char])
    return c
  }

  async getCharacters(slugs: string[]) {
    if (!slugs.length) return []
    await this.db()
    const docs = await CharacterModel.find({ slug: { $in: slugs } }).lean()
    const chars = docs.length ? docs.map((d) => toCharacter(d as Raw)) : await jsonFallback.getCharacters(slugs)
    return this.withCounts(chars)
  }
}
