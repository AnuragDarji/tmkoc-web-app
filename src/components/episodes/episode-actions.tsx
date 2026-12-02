'use client'
import Link from 'next/link'
import { Check, Play, RotateCcw } from 'lucide-react'
import { useHistory, useHydrated } from '@/hooks/use-local'
import { setCompleted } from '@/lib/storage/actions'
import { FavoriteButton, WatchlistButton } from './watchlist-button'
import { ProgressBar } from '@/components/ui/progress-bar'
import { formatDuration } from '@/utils/format'

export function EpisodeActions({ episodeNumber, duration, playable }: { episodeNumber: number; duration: number; playable: boolean }) {
  const history = useHistory()
  const hydrated = useHydrated()
  const h = hydrated ? history[episodeNumber] : undefined
  const inProgress = h && !h.c && h.p > 15
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/watch/${episodeNumber}`} className="btn btn-gold" aria-disabled={!playable}>
          <Play className="size-3.5" fill="currentColor" strokeWidth={0} />
          {inProgress ? `Resume · ${formatDuration(h.p)}` : h?.c ? 'Watch Again' : 'Watch Now'}
        </Link>
        <WatchlistButton episodeNumber={episodeNumber} />
        <FavoriteButton episodeNumber={episodeNumber} />
        <button
          type="button"
          onClick={() => setCompleted(episodeNumber, !h?.c, duration)}
          aria-pressed={Boolean(h?.c)}
          title={h?.c ? 'Mark as unwatched' : 'Mark as watched'}
          aria-label={h?.c ? 'Mark as unwatched' : 'Mark as watched'}
          className={`btn-icon ${h?.c ? 'border-gold bg-gold text-noir hover:text-noir' : ''}`}
        >
          {h?.c ? <Check className="size-4" strokeWidth={1.8} /> : <RotateCcw className="size-4 rotate-180" strokeWidth={1.25} />}
        </button>
      </div>
      {inProgress && h.d > 0 && (
        <div className="mt-5 max-w-sm">
          <ProgressBar value={h.p / h.d} />
          <p className="meta mt-2">{Math.round((h.p / h.d) * 100)}% watched</p>
        </div>
      )}
      {h?.c && <p className="meta mt-4 text-gold">Completed · watched {h.n} time{h.n === 1 ? '' : 's'}</p>}
      {!playable && <p className="mt-4 text-sm text-stone">No video is linked to this record yet — it will become playable after the next YouTube sync.</p>}
    </div>
  )
}
