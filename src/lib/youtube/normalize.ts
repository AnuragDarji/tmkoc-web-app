import type { YouTubeVideo } from './client'
import { parseIsoDuration, youtubeThumb } from '../../utils/format'

export interface NormalizeOptions {
  titleFilter: RegExp | null
  episodeNumberRegex: RegExp
  minFullEpisodeSeconds: number
}

export interface NormalizedVideo {
  videoId: string
  channelId: string
  episodeNumber: number | null
  title: string
  description: string
  releaseDate: string
  duration: number
  thumbnailUrl: string
  viewCount: number
  embeddable: boolean
  isFull: boolean
  rejected?: RejectReason
}

export type RejectReason = 'title-filter' | 'no-episode-number' | 'not-public' | 'compilation' | 'promo'

/**
 * Default episode-number pattern (use with the `iu` flags). Matches, for example:
 *   "Full Episode 4800", "Ep 4800", "Ep. 4800", "EP-4800", "Ep - 4800", "Ep: 4800",
 *   "Episode No. 4800", "Ep #4800", "SE 02 EP 583", "एपिसोड 4800".
 * "ep" must start a word, so "Deep 2" or "Jeep 4" never match.
 */
export const DEFAULT_EPISODE_NUMBER_REGEX = String.raw`(?:^|[^\p{L}\p{N}])(?:ep(?:isode)?|एपिसोड)\s*(?:no\.?)?\s*[.:#\-–—]?\s*#?\s*(\d{1,5})(?!\d)`

/** Default show-name filter (case-insensitive): common spellings in English and Hindi. */
export const DEFAULT_TITLE_FILTER = 'taarak|tarak|tmkoc|ooltah|ulta chashm|chashmah|chasmah|तारक'

const PROMO = /\b(?:promo|precap|pre-cap|teaser|sneak\s*peek|coming\s+up\s+next)\b/i
const COMPILATION_WORDS = /\b(?:compilation|marathon|back\s*to\s*back|binge|non[\s-]?stop|jukebox)\b/i
const RANGE = /(\d{1,5})\s*(?:-|–|—|to|से|&|and)\s*(?:ep(?:isode)?\.?\s*)?(\d{1,5})(?!\d)/gi

/** True when the title covers several episodes, e.g. "Ep 2345 - 2350" (but not "Ep 3500 - 15th Nov"). */
function isCompilation(title: string, episodeNumber: number): boolean {
  if (COMPILATION_WORDS.test(title)) return true
  for (const m of title.matchAll(RANGE)) {
    const a = Number(m[1])
    const b = Number(m[2])
    if (a === episodeNumber && b > a && b - a <= 100) return true
  }
  return false
}

/** Reads the episode number from a title, or null. */
export function extractEpisodeNumber(title: string, regex: RegExp): number | null {
  const m = new RegExp(regex.source, regex.flags.replace('g', '')).exec(title)
  const n = m ? Number(m[1]) : NaN
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * Cheap title-only check used on playlist items BEFORE spending videos.list quota.
 * Returns the reject reason, or null when the title looks like a single full episode.
 */
export function prefilterTitle(title: string, opts: Pick<NormalizeOptions, 'titleFilter' | 'episodeNumberRegex'>): RejectReason | null {
  if (!title || /^(?:private|deleted)\s+video$/i.test(title)) return 'not-public'
  if (opts.titleFilter && !opts.titleFilter.test(title)) return 'title-filter'
  if (PROMO.test(title)) return 'promo'
  const n = extractEpisodeNumber(title, opts.episodeNumberRegex)
  if (n === null) return 'no-episode-number'
  if (isCompilation(title, n)) return 'compilation'
  return null
}

/** Picks the best stored thumbnail URL without any extra API calls. */
function bestThumb(v: YouTubeVideo): string {
  const t = v.snippet?.thumbnails ?? {}
  return (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ?? youtubeThumb(v.id)
}

/** Removes channel boilerplate (hashtags, link spam, subscribe prompts) from descriptions. */
export function cleanDescription(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => !/^\s*(#\w+\s*)+$/.test(l))
    .filter((l) => !/https?:\/\//i.test(l))
    .filter((l) => !/subscribe|click here|follow us|download the app/i.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2000)
}

export function normalizeVideo(v: YouTubeVideo, opts: NormalizeOptions): NormalizedVideo {
  const title = (v.snippet?.title ?? '').trim()
  const duration = parseIsoDuration(v.contentDetails?.duration)
  const episodeNumber = extractEpisodeNumber(title, opts.episodeNumberRegex)
  const base: NormalizedVideo = {
    videoId: v.id,
    channelId: v.snippet?.channelId ?? '',
    episodeNumber,
    title,
    description: cleanDescription(v.snippet?.description ?? ''),
    releaseDate: (v.snippet?.publishedAt ?? '').slice(0, 10),
    duration,
    thumbnailUrl: bestThumb(v),
    viewCount: Number(v.statistics?.viewCount ?? 0),
    embeddable: v.status?.embeddable !== false,
    isFull: duration >= opts.minFullEpisodeSeconds,
  }
  if (v.status?.privacyStatus && v.status.privacyStatus !== 'public') return { ...base, rejected: 'not-public' }
  const reason = prefilterTitle(title, opts)
  if (reason) return { ...base, rejected: reason }
  return base
}

/** Leading "FULL EPISODE 4801 - ", "SE 01 EP 01 - ", "Ep 2345: " style prefixes. */
const EPISODE_PREFIX = /^\s*(?:se\s*\d{1,2}\s*)?(?:full\s+)?(?:ep(?:isode)?|एपिसोड)\s*(?:no\.?)?\s*[.:#\-–—]?\s*#?\s*\d{1,5}\s*[-–—:]\s*/iu
const SHOW_NAME = /taa?rak\s*mehta|tmkoc|ooltah\s*chas|full\s*episode|^ep(isode)?\.?\s*\d+|^\d{1,2}\s+\w+\s+\d{4}$/i

/** Strips the show name / "Full Episode 123" boilerplate to leave a readable title. */
export function displayTitle(raw: string): string {
  const parts = raw
    .split('|')
    .map((p) => p.replace(EPISODE_PREFIX, '').trim())
    .filter((p) => p && !SHOW_NAME.test(p))
  return (parts[0] ?? raw).replace(/\s{2,}/g, ' ').trim() || raw
}
