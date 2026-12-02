'use client'
/**
 * Tiny, validated LocalStorage store.
 *  - versioned keys (tmkoc:v1:*), safe JSON parsing, zod validation
 *  - corrupt/outdated data is salvaged record-by-record or reset to defaults
 *  - cross-tab sync via the `storage` event, React binding via useSyncExternalStore
 */
import { z } from 'zod'
import {
  activitySchema,
  historyEntrySchema,
  prefsSchema,
  profileSchema,
  watchlistSchema,
  type Activity,
  type Favorites,
  type HistoryMap,
  type Prefs,
  type Profile,
  type Watchlist,
} from './schemas'

const PREFIX = 'tmkoc:v1:'
const MAX_HISTORY = 6000

type Key = 'history' | 'watchlist' | 'favorites' | 'profile' | 'prefs' | 'activity'

interface Def<T> {
  defaults: () => T
  parse: (raw: unknown) => T
}

const defs: { [K in Key]: Def<unknown> } = {
  history: {
    defaults: () => ({}),
    parse: (raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
      const out: HistoryMap = {}
      for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^\d{1,6}$/.test(k)) continue
        const p = historyEntrySchema.safeParse(v)
        if (p.success) out[k] = p.data
      }
      return out
    },
  },
  watchlist: {
    defaults: () => [],
    parse: (raw) => {
      const arr = Array.isArray(raw) ? raw : []
      const seen = new Set<number>()
      return arr
        .map((x) => watchlistSchema.element.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data!)
        .filter((x) => !seen.has(x.n) && seen.add(x.n))
    },
  },
  favorites: {
    defaults: () => ({ episodes: [], storylines: [] }),
    parse: (raw) => {
      const r = raw as Partial<Favorites> | null
      return {
        episodes: z.array(z.number().int().positive()).catch([]).parse(r?.episodes),
        storylines: z.array(z.string().max(100)).catch([]).parse(r?.storylines),
      } satisfies Favorites
    },
  },
  profile: { defaults: () => null, parse: (raw) => profileSchema.nullable().catch(null).parse(raw ?? null) },
  prefs: {
    defaults: () => ({ autoplayNext: true, sort: 'newest', playbackRate: 1 }),
    parse: (raw) => {
      const base = { autoplayNext: true, sort: 'newest', playbackRate: 1 }
      const r = prefsSchema.partial().catch({}).parse(raw ?? {})
      return { ...base, ...r }
    },
  },
  activity: {
    defaults: () => ({ days: [], totalSeconds: 0 }),
    parse: (raw) => activitySchema.catch({ days: [], totalSeconds: 0 }).parse(raw ?? undefined),
  },
}

const cache = new Map<Key, unknown>()
const listeners = new Map<Key, Set<() => void>>()

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null // Safari private mode / disabled storage
  }
}

export function read<T>(key: Key): T {
  if (cache.has(key)) return cache.get(key) as T
  const def = defs[key]
  let value: unknown = def.defaults()
  const raw = storage()?.getItem(PREFIX + key)
  if (raw) {
    try {
      value = def.parse(JSON.parse(raw))
    } catch {
      value = def.defaults() // invalid JSON → reset
    }
  }
  cache.set(key, value)
  return value as T
}

export function write<T>(key: Key, value: T) {
  cache.set(key, value)
  try {
    storage()?.setItem(PREFIX + key, JSON.stringify(value))
  } catch (err) {
    // Quota exceeded → trim the largest collection and retry once.
    if (key === 'history') {
      const trimmed = trimHistory(value as HistoryMap, Math.floor(MAX_HISTORY / 2))
      cache.set(key, trimmed)
      try {
        storage()?.setItem(PREFIX + key, JSON.stringify(trimmed))
      } catch {
        /* give up silently: in-memory state still works */
      }
    } else console.warn('[storage] could not persist', key, err)
  }
  listeners.get(key)?.forEach((l) => l())
}

export function update<T>(key: Key, fn: (prev: T) => T) {
  write(key, fn(read<T>(key)))
}

export function subscribe(key: Key, cb: () => void) {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key)!.add(cb)
  return () => listeners.get(key)!.delete(cb)
}

export const serverDefault = <T,>(key: Key) => defs[key].defaults() as T
const serverSnapshots = new Map<Key, unknown>()
export function getServerSnapshot<T>(key: Key): T {
  if (!serverSnapshots.has(key)) serverSnapshots.set(key, defs[key].defaults())
  return serverSnapshots.get(key) as T
}

export function trimHistory(map: HistoryMap, max = MAX_HISTORY): HistoryMap {
  const entries = Object.entries(map)
  if (entries.length <= max) return map
  return Object.fromEntries(entries.sort((a, b) => b[1].t - a[1].t).slice(0, max))
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (!e.key?.startsWith(PREFIX)) return
    const key = e.key.slice(PREFIX.length) as Key
    if (!(key in defs)) return
    cache.delete(key)
    listeners.get(key)?.forEach((l) => l())
  })
}

export function clearAll() {
  for (const key of Object.keys(defs) as Key[]) {
    if (key === 'profile') continue
    storage()?.removeItem(PREFIX + key)
    cache.delete(key)
    listeners.get(key)?.forEach((l) => l())
  }
}

export type { Activity, Favorites, HistoryMap, Prefs, Profile, Watchlist, Key }
