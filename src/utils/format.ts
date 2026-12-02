/** Formatting helpers shared by server & client. Pure functions only. */

export function formatDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds < 0) return '—'
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = Math.floor(totalSeconds % 60)
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

/** "1h 24m" style, used for watch-time stats. */
export function formatWatchTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h >= 1) return `${h.toLocaleString('en-IN')}h ${m}m`
  if (m >= 1) return `${m}m`
  return `${s}s`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Deterministic date formatting (no locale/timezone drift between server and client). */
export function formatDate(iso: string | undefined | null): string {
  if (!iso) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return '—'
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

export function formatEpisodeNumber(n: number): string {
  return `Ep. ${n.toLocaleString('en-IN')}`
}

export function padEpisode(n: number): string {
  return String(n).padStart(4, '0')
}

/** Parse ISO-8601 durations like PT1H2M3S → seconds. */
export function parseIsoDuration(iso: string | undefined | null): number {
  if (!iso) return 0
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso)
  if (!m) return 0
  const [, d, h, mi, s] = m
  return Number(d || 0) * 86400 + Number(h || 0) * 3600 + Number(mi || 0) * 60 + Math.round(Number(s || 0))
}

export function toIsoDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s || (!h && !m) ? `${s}S` : ''}`
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function truncate(text: string, max: number): string {
  if (!text) return ''
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/** Standard YouTube thumbnail URL for a stored video ID (no API call). */
export function youtubeThumb(videoId: string, quality: 'hq' | 'maxres' | 'mq' | 'sd' = 'hq'): string {
  if (!videoId) return ''
  const file = { hq: 'hqdefault', maxres: 'maxresdefault', mq: 'mqdefault', sd: 'sddefault' }[quality]
  return `https://i.ytimg.com/vi/${videoId}/${file}.jpg`
}

/** Seeded permutation key: distinct for every n < 1_000_003, stable across pages. */
export const SHUFFLE_PRIME = 1_000_003
export function shuffleMultiplier(seed: number): number {
  // Knuth multiplicative hash spreads small seeds across the whole field, giving a
  // well-mixed (Weyl-sequence) ordering that MongoDB can reproduce with $mod/$multiply.
  const h = Number((BigInt(Math.abs(Math.floor(seed)) + 1) * 2654435761n) % BigInt(SHUFFLE_PRIME - 2))
  return 1 + Math.max(h, 1)
}
export function shuffleKey(n: number, seed: number): number {
  return (n * shuffleMultiplier(seed)) % SHUFFLE_PRIME
}

export function yearOf(iso: string): number {
  return Number(iso.slice(0, 4))
}
