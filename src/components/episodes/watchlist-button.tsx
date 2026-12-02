'use client'
import { Bookmark, BookmarkCheck, Heart } from 'lucide-react'
import { useFavorites, useHydrated, useWatchlist } from '@/hooks/use-local'
import { toggleFavoriteEpisode, toggleWatchlist } from '@/lib/storage/actions'

export function WatchlistButton({ episodeNumber, variant = 'full' }: { episodeNumber: number; variant?: 'full' | 'icon' }) {
  const list = useWatchlist()
  const hydrated = useHydrated()
  const saved = hydrated && list.some((x) => x.n === episodeNumber)
  const Icon = saved ? BookmarkCheck : Bookmark
  const label = saved ? 'Remove from watchlist' : 'Add to watchlist'
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          toggleWatchlist(episodeNumber)
        }}
        aria-pressed={saved}
        aria-label={label}
        title={label}
        className={`inline-flex size-9 items-center justify-center border backdrop-blur-sm transition-colors duration-300 ${
          saved ? 'border-gold bg-gold text-noir' : 'border-ivory/25 bg-noir/60 text-ivory hover:border-gold hover:text-gold'
        }`}
      >
        <Icon className="size-4" strokeWidth={1.4} />
      </button>
    )
  }
  return (
    <button type="button" onClick={() => toggleWatchlist(episodeNumber)} aria-pressed={saved} className={`btn ${saved ? 'btn-outline border-gold text-gold' : 'btn-outline'}`}>
      <Icon className="size-4" strokeWidth={1.25} />
      {saved ? 'In Watchlist' : 'Add to Watchlist'}
    </button>
  )
}

export function FavoriteButton({ episodeNumber }: { episodeNumber: number }) {
  const fav = useFavorites()
  const hydrated = useHydrated()
  const on = hydrated && fav.episodes.includes(episodeNumber)
  return (
    <button
      type="button"
      onClick={() => toggleFavoriteEpisode(episodeNumber)}
      aria-pressed={on}
      aria-label={on ? 'Remove from favourites' : 'Mark as favourite'}
      title={on ? 'Favourite' : 'Mark as favourite'}
      className={`btn-icon ${on ? 'border-gold text-gold' : ''}`}
    >
      <Heart className="size-4" strokeWidth={1.25} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
