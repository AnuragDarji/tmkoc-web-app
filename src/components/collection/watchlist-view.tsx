'use client'
import { useMemo, useState } from 'react'
import { Bookmark, Heart, Library } from 'lucide-react'
import { useFavorites, useHydrated, useWatchlist } from '@/hooks/use-local'
import { useEpisodeCards } from '@/hooks/use-episode-cards'
import { clearWatchlist } from '@/lib/storage/actions'
import { EpisodeGrid } from '@/components/episodes/episode-grid'
import { StorylineCard, type StorylineCardData } from '@/components/storylines/storyline-card'
import { EmptyState } from '@/components/ui/empty-state'
import { GridSkeleton } from '@/components/ui/skeleton'
import { Tabs } from './tabs'

type Tab = 'watchlist' | 'favorites' | 'storylines'

export function WatchlistView({ storylines }: { storylines: StorylineCardData[] }) {
  const [tab, setTab] = useState<Tab>('watchlist')
  const [confirm, setConfirm] = useState(false)
  const watchlist = useWatchlist()
  const favorites = useFavorites()
  const hydrated = useHydrated()
  const numbers = useMemo(() => (!hydrated ? [] : tab === 'watchlist' ? watchlist.map((x) => x.n) : tab === 'favorites' ? favorites.episodes : []), [hydrated, tab, watchlist, favorites])
  const { items, loading } = useEpisodeCards(numbers)
  const savedArcs = storylines.filter((s) => favorites.storylines.includes(s.slug))

  return (
    <div className="page">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <Tabs<Tab>
          label="Saved content"
          value={tab}
          onChange={(v) => {
            setTab(v)
            setConfirm(false)
          }}
          tabs={[
            { value: 'watchlist', label: 'Watchlist', count: hydrated ? watchlist.length : 0 },
            { value: 'favorites', label: 'Favourite episodes', count: hydrated ? favorites.episodes.length : 0 },
            { value: 'storylines', label: 'Saved storylines', count: hydrated ? favorites.storylines.length : 0 },
          ]}
        />
        {tab === 'watchlist' && watchlist.length > 0 && (
          confirm ? (
            <span className="flex items-center gap-4 text-xs">
              <span className="text-stone">Remove all {watchlist.length}?</span>
              <button className="text-danger hover:underline" onClick={() => { clearWatchlist(); setConfirm(false) }}>Yes, clear</button>
              <button className="text-muted hover:text-ivory" onClick={() => setConfirm(false)}>Cancel</button>
            </span>
          ) : (
            <button className="meta hover:text-danger" onClick={() => setConfirm(true)}>Clear watchlist</button>
          )
        )}
      </div>

      {!hydrated || (loading && numbers.length > 0) ? (
        <GridSkeleton count={4} />
      ) : tab === 'storylines' ? (
        savedArcs.length ? (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {savedArcs.map((s) => (
              <li key={s.slug}><StorylineCard storyline={s} /></li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Library className="size-8" strokeWidth={1} />} title="No saved storylines" body="Save an arc from its storyline page to binge it later." action={{ href: '/storylines', label: 'Browse storylines' }} />
        )
      ) : items.length ? (
        <EpisodeGrid episodes={items} />
      ) : tab === 'watchlist' ? (
        <EmptyState icon={<Bookmark className="size-8" strokeWidth={1} />} title="Your watchlist awaits" body="Tap the bookmark on any episode to save it for a quiet evening. Your list stays in this browser — no account needed." action={{ href: '/episodes', label: 'Discover episodes' }} />
      ) : (
        <EmptyState icon={<Heart className="size-8" strokeWidth={1} />} title="No favourites yet" body="Mark episodes you love with the heart on their details page." action={{ href: '/episodes', label: 'Find a favourite' }} />
      )}
    </div>
  )
}
