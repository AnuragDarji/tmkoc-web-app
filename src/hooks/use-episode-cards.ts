'use client'
import { useEffect, useMemo, useState } from 'react'
import type { EpisodeCard } from '@/types'

/** Fetches card data for a list of episode numbers (watchlist / history), preserving order. */
export function useEpisodeCards(numbers: number[]) {
  const key = numbers.join(',')
  const [state, setState] = useState<{ key: string; items: EpisodeCard[]; loading: boolean; error: boolean }>({
    key: '',
    items: [],
    loading: false,
    error: false,
  })
  useEffect(() => {
    if (!key) return
    const ctrl = new AbortController()
    fetch('/api/episodes/by-numbers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numbers: key.split(',').map(Number).slice(0, 500) }),
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { items: EpisodeCard[] }) => setState({ key, items: d.items, loading: false, error: false }))
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setState({ key, items: [], loading: false, error: true })
      })
    return () => ctrl.abort()
  }, [key])
  return useMemo(() => {
    if (!key) return { items: [] as EpisodeCard[], loading: false, error: false }
    const ready = state.key === key
    return { items: ready ? state.items : [], loading: !ready, error: ready && state.error }
  }, [key, state])
}
