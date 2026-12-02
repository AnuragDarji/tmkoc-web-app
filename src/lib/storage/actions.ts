'use client'
import { read, update, write, trimHistory } from './store'
import type { Activity, Favorites, HistoryEntry, HistoryMap, Prefs, Profile, Watchlist } from './schemas'
import { siteConfig } from '@/config/site'
import { DEFAULT_AVATAR } from '@/utils/fan'

export function randomId(bytes = 24): string {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function localDay(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/* ── Profile / anonymous identity ─────────────────────────────── */
export function ensureProfile(): Profile {
  const existing = read<Profile | null>('profile')
  if (existing) return existing
  const profile: Profile = {
    visitorId: randomId(),
    ownerToken: randomId(32),
    displayName: '',
    avatar: DEFAULT_AVATAR,
    createdAt: Date.now(),
    leaderboardOptIn: false,
  }
  write('profile', profile)
  return profile
}

export function updateProfile(patch: Partial<Pick<Profile, 'displayName' | 'avatar' | 'leaderboardOptIn'>>) {
  const p = ensureProfile()
  write('profile', { ...p, ...patch })
}

/* ── Watch history & progress ─────────────────────────────────── */
interface EpisodeRef {
  episodeNumber: number
  duration: number
  storylineId?: string | null
  title?: string
}

const entryFor = (map: HistoryMap, ep: EpisodeRef): HistoryEntry =>
  map[ep.episodeNumber] ?? { p: 0, d: ep.duration, t: Date.now(), c: false, n: 0, w: 0, s: ep.storylineId ?? null, ti: ep.title }

/** Called once when playback starts in a new session. */
export function registerPlay(ep: EpisodeRef) {
  update<HistoryMap>('history', (map) => {
    const e = entryFor(map, ep)
    return trimHistory({ ...map, [ep.episodeNumber]: { ...e, n: e.n + 1, t: Date.now(), s: ep.storylineId ?? e.s, ti: ep.title ?? e.ti } })
  })
}

/**
 * Persist position; `watchedDelta` is real seconds of playback since the last save.
 * Returns whether the episode just crossed the completion threshold.
 */
export function saveProgress(ep: EpisodeRef, position: number, duration: number, watchedDelta = 0): boolean {
  let justCompleted = false
  update<HistoryMap>('history', (map) => {
    const e = entryFor(map, ep)
    const d = duration > 0 ? duration : e.d
    const done = d > 0 && position / d >= siteConfig.completionThreshold
    justCompleted = done && !e.c
    return {
      ...map,
      [ep.episodeNumber]: {
        ...e,
        p: done ? 0 : Math.max(0, Math.floor(position)),
        d: Math.floor(d),
        t: Date.now(),
        c: e.c || done,
        w: e.w + Math.max(0, Math.min(watchedDelta, 60)),
        s: ep.storylineId ?? e.s,
        ti: ep.title ?? e.ti,
      },
    }
  })
  if (watchedDelta > 0) {
    update<Activity>('activity', (a) => {
      const today = localDay()
      const days = a.days.includes(today) ? a.days : [...a.days, today].slice(-400)
      return { days, totalSeconds: a.totalSeconds + Math.min(watchedDelta, 60) }
    })
  }
  return justCompleted
}

export function setCompleted(episodeNumber: number, completed: boolean, duration = 0) {
  update<HistoryMap>('history', (map) => {
    const e = map[episodeNumber] ?? { p: 0, d: duration, t: Date.now(), c: false, n: 0, w: 0 }
    return { ...map, [episodeNumber]: { ...e, c: completed, p: completed ? 0 : e.p, t: Date.now(), n: Math.max(e.n, completed ? 1 : e.n) } }
  })
}

export function removeFromHistory(episodeNumber: number) {
  update<HistoryMap>('history', (map) => {
    const next = { ...map }
    delete next[episodeNumber]
    return next
  })
}

export function clearHistory() {
  write<HistoryMap>('history', {})
  write<Activity>('activity', { days: [], totalSeconds: 0 })
}

/* ── Watchlist & favourites ───────────────────────────────────── */
export function toggleWatchlist(n: number): boolean {
  let added = false
  update<Watchlist>('watchlist', (list) => {
    if (list.some((x) => x.n === n)) return list.filter((x) => x.n !== n)
    added = true
    return [{ n, t: Date.now() }, ...list].slice(0, 2000)
  })
  return added
}

export function clearWatchlist() {
  write<Watchlist>('watchlist', [])
}

export function toggleFavoriteEpisode(n: number) {
  update<Favorites>('favorites', (f) => ({
    ...f,
    episodes: f.episodes.includes(n) ? f.episodes.filter((x) => x !== n) : [n, ...f.episodes].slice(0, 2000),
  }))
}

export function toggleFavoriteStoryline(slug: string) {
  update<Favorites>('favorites', (f) => ({
    ...f,
    storylines: f.storylines.includes(slug) ? f.storylines.filter((x) => x !== slug) : [slug, ...f.storylines].slice(0, 500),
  }))
}

export function setPrefs(patch: Partial<Prefs>) {
  update<Prefs>('prefs', (p) => ({ ...p, ...patch }))
}
