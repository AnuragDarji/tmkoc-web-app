'use client'
import { useEffect, useMemo, useState } from 'react'
import type { EpisodeCard as Card } from '@/types'
import { useHistory, useHydrated, useWatchlist } from '@/hooks/use-local'
import { useEpisodeCards } from '@/hooks/use-episode-cards'
import { SectionHeading } from '@/components/ui/section-heading'
import { EpisodeCard } from '@/components/episodes/episode-card'
import { Carousel } from './carousel'

function Row({ eyebrow, title, href, items }: { eyebrow: string; title: string; href?: string; items: Card[] }) {
  if (!items.length) return null
  return (
    <section className="page mt-20 sm:mt-28">
      <SectionHeading eyebrow={eyebrow} title={title} href={href} />
      <Carousel label={title}>
        {items.map((e) => (
          <EpisodeCard key={e.episodeNumber} episode={e} />
        ))}
      </Carousel>
    </section>
  )
}

/** In-progress episodes from LocalStorage, most recent first. */
export function ContinueWatchingRow() {
  const history = useHistory()
  const hydrated = useHydrated()
  const numbers = useMemo(
    () =>
      hydrated
        ? Object.entries(history)
            .filter(([, h]) => !h.c && h.p > 15)
            .sort((a, b) => b[1].t - a[1].t)
            .slice(0, 16)
            .map(([n]) => Number(n))
        : [],
    [history, hydrated],
  )
  const { items } = useEpisodeCards(numbers)
  return <Row eyebrow="Pick up where you left off" title="Continue Watching" href="/history" items={items} />
}

export function WatchlistRow() {
  const list = useWatchlist()
  const hydrated = useHydrated()
  const numbers = useMemo(() => (hydrated ? list.slice(0, 16).map((x) => x.n) : []), [list, hydrated])
  const { items } = useEpisodeCards(numbers)
  return <Row eyebrow="Saved for later" title="Your Watchlist" href="/watchlist" items={items} />
}

/** Recommendations from local viewing history (server ranks; nothing personal is stored server-side). */
export function RecommendedRow() {
  const history = useHistory()
  const hydrated = useHydrated()
  const recent = useMemo(
    () =>
      hydrated
        ? Object.entries(history)
            .sort((a, b) => b[1].t - a[1].t)
            .slice(0, 200)
            .map(([n]) => Number(n))
        : [],
    [history, hydrated],
  )
  const key = recent.slice(0, 30).join(',')
  const [state, setState] = useState<{ key: string; items: Card[] }>({ key: '', items: [] })
  useEffect(() => {
    if (!key) return
    const ctrl = new AbortController()
    fetch('/api/episodes/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ watched: key.split(',').map(Number), limit: 12 }),
      signal: ctrl.signal,
    })
      .then((r) => r.json())
      .then((d: { items: Card[] }) => setState({ key, items: d.items ?? [] }))
      .catch(() => {})
    return () => ctrl.abort()
  }, [key])
  return <Row eyebrow="Because you watched" title="Recommended for You" items={key && state.key === key ? state.items : []} />
}
