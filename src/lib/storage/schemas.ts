import { z } from 'zod'

/** One record per episode the visitor has opened. Short keys keep LocalStorage small. */
export const historyEntrySchema = z.object({
  /** last playback position (s) */
  p: z.number().min(0).max(86400),
  /** known duration (s) */
  d: z.number().min(0).max(86400),
  /** last watched timestamp (ms) */
  t: z.number().int().min(0),
  /** completed */
  c: z.boolean(),
  /** watch count (times opened/played) */
  n: z.number().int().min(0).max(100000),
  /** seconds actually watched (all sessions) */
  w: z.number().min(0).max(10_000_000),
  /** storyline slug (for "favourite storyline" stats) */
  s: z.string().max(100).nullable().optional(),
  /** title snapshot for offline display */
  ti: z.string().max(300).optional(),
})
export type HistoryEntry = z.infer<typeof historyEntrySchema>
export type HistoryMap = Record<string, HistoryEntry>

export const watchlistSchema = z.array(z.object({ n: z.number().int().positive(), t: z.number().int().min(0) }))
export type Watchlist = z.infer<typeof watchlistSchema>

export const favoritesSchema = z.object({
  episodes: z.array(z.number().int().positive()),
  storylines: z.array(z.string().max(100)),
})
export type Favorites = z.infer<typeof favoritesSchema>

export const profileSchema = z.object({
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  ownerToken: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  displayName: z.string().max(32),
  avatar: z.string().max(32),
  createdAt: z.number().int(),
  leaderboardOptIn: z.boolean(),
})
export type Profile = z.infer<typeof profileSchema>

export const prefsSchema = z.object({
  autoplayNext: z.boolean(),
  sort: z.enum(['newest', 'oldest', 'unwatched', 'most-watched', 'longest', 'shuffle']),
  playbackRate: z.number().min(0.25).max(2),
})
export type Prefs = z.infer<typeof prefsSchema>

export const activitySchema = z.object({
  /** local calendar days (YYYY-MM-DD) with any playback */
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  totalSeconds: z.number().min(0),
})
export type Activity = z.infer<typeof activitySchema>
