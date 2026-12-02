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
  rejected?: 'title-filter' | 'no-episode-number' | 'not-public'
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
  const m = opts.episodeNumberRegex.exec(title)
  const episodeNumber = m ? Number(m[1]) : null
  const base: NormalizedVideo = {
    videoId: v.id,
    channelId: v.snippet?.channelId ?? '',
    episodeNumber: episodeNumber && episodeNumber > 0 ? episodeNumber : null,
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
  if (opts.titleFilter && !opts.titleFilter.test(title)) return { ...base, rejected: 'title-filter' }
  if (base.episodeNumber === null) return { ...base, rejected: 'no-episode-number' }
  return base
}

/** Strips the show name / "Full Episode 123" boilerplate to leave a readable title. */
export function displayTitle(raw: string): string {
  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter((p) => p && !/taarak\s*mehta|full\s*episode|^ep(isode)?\.?\s*\d+|^\d{1,2}\s+\w+\s+\d{4}$/i.test(p))
  return (parts[0] ?? raw).replace(/\s{2,}/g, ' ').trim() || raw
}
