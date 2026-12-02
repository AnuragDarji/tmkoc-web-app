'use client'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { getServerSnapshot, read, subscribe, type Key } from '@/lib/storage/store'
import type { Activity, Favorites, HistoryMap, Prefs, Profile, Watchlist } from '@/lib/storage/schemas'
import { ensureProfile } from '@/lib/storage/actions'

function useStore<T>(key: Key): T {
  return useSyncExternalStore(
    useCallback((cb) => subscribe(key, cb), [key]),
    () => read<T>(key),
    () => getServerSnapshot<T>(key),
  )
}

export const useHistory = () => useStore<HistoryMap>('history')
export const useWatchlist = () => useStore<Watchlist>('watchlist')
export const useFavorites = () => useStore<Favorites>('favorites')
export const usePrefs = () => useStore<Prefs>('prefs')
export const useActivity = () => useStore<Activity>('activity')

/** Lazily creates the anonymous identity on the client. */
export function useProfile(): Profile | null {
  const p = useStore<Profile | null>('profile')
  useEffect(() => {
    if (!p) ensureProfile()
  }, [p])
  return p
}

/** True after hydration — use to avoid flashing LocalStorage-dependent UI during SSR. */
const noopSubscribe = () => () => {}
export function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false)
}
