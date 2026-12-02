import type { Activity, HistoryMap } from './schemas'
import { fanLevelFor } from '@/utils/fan'

export interface LocalStats {
  episodesWatched: number
  completed: number
  inProgress: number
  totalWatchSeconds: number
  currentStreak: number
  longestStreak: number
  favoriteStoryline: string | null
  completionPct: number
  level: ReturnType<typeof fanLevelFor>
}

function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

export function streaks(days: string[], today: string) {
  const sorted = [...new Set(days)].sort()
  let longest = 0
  let run = 0
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && dayDiff(sorted[i - 1], sorted[i]) === 1 ? run + 1 : 1
    longest = Math.max(longest, run)
  }
  const last = sorted.at(-1)
  const current = last && dayDiff(last, today) <= 1 ? run : 0
  return { current, longest }
}

export function computeStats(history: HistoryMap, activity: Activity, totalEpisodes: number, today: string): LocalStats {
  const entries = Object.values(history)
  const completed = entries.filter((e) => e.c).length
  const watched = entries.filter((e) => e.c || e.w >= 60 || e.p >= 60).length
  const inProgress = entries.filter((e) => !e.c && e.p > 0).length
  const totalWatchSeconds = Math.max(activity.totalSeconds, entries.reduce((s, e) => s + e.w, 0))
  const arcCount = new Map<string, number>()
  for (const e of entries) if (e.s) arcCount.set(e.s, (arcCount.get(e.s) ?? 0) + 1)
  const favoriteStoryline = [...arcCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const { current, longest } = streaks(activity.days, today)
  return {
    episodesWatched: watched,
    completed,
    inProgress,
    totalWatchSeconds,
    currentStreak: current,
    longestStreak: longest,
    favoriteStoryline,
    completionPct: totalEpisodes ? Math.min(100, (completed / totalEpisodes) * 100) : 0,
    level: fanLevelFor(completed),
  }
}
