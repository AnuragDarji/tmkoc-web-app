'use client'
import Link from 'next/link'
import { Heart, Play, StepForward } from 'lucide-react'
import { useFavorites, useHistory, useHydrated } from '@/hooks/use-local'
import { toggleFavoriteStoryline } from '@/lib/storage/actions'
import { ProgressBar } from '@/components/ui/progress-bar'

/** Start from the first episode, or continue from the last watched one (chronological storyline order). */
export function StorylineActions({ slug, episodeIds }: { slug: string; episodeIds: number[] }) {
  const history = useHistory()
  const favorites = useFavorites()
  const hydrated = useHydrated()
  const fav = hydrated && favorites.storylines.includes(slug)
  const done = hydrated ? episodeIds.filter((n) => history[n]?.c).length : 0
  let continueAt: number | null = null
  if (hydrated) {
    const touched = episodeIds.filter((n) => history[n])
    const last = touched.sort((a, b) => history[b].t - history[a].t)[0]
    if (last !== undefined) {
      const h = history[last]
      continueAt = !h.c ? last : (episodeIds.find((n) => n > last && !history[n]?.c) ?? null)
    }
  }
  const first = episodeIds[0]
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {first !== undefined && (
          <Link href={`/watch/${continueAt ?? first}?storyline=${slug}`} className="btn btn-gold">
            {continueAt ? <StepForward className="size-4" strokeWidth={1.25} /> : <Play className="size-3.5" fill="currentColor" strokeWidth={0} />}
            {continueAt ? `Continue · Ep. ${continueAt}` : 'Watch Storyline'}
          </Link>
        )}
        {continueAt && first !== undefined && (
          <Link href={`/watch/${first}?storyline=${slug}`} className="btn btn-outline">
            Start from the beginning
          </Link>
        )}
        <button type="button" onClick={() => toggleFavoriteStoryline(slug)} aria-pressed={fav} className={`btn btn-outline ${fav ? 'border-gold text-gold' : ''}`}>
          <Heart className="size-4" strokeWidth={1.25} fill={fav ? 'currentColor' : 'none'} />
          {fav ? 'Saved storyline' : 'Save storyline'}
        </button>
      </div>
      {done > 0 && (
        <div className="mt-6 max-w-sm">
          <ProgressBar value={done / Math.max(1, episodeIds.length)} />
          <p className="meta mt-2">
            {done} of {episodeIds.length} watched
          </p>
        </div>
      )}
    </div>
  )
}
