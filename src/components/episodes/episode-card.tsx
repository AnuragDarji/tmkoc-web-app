'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Check, Play } from 'lucide-react'
import type { EpisodeCard as Card } from '@/types'
import { Thumb } from '@/components/ui/thumb'
import { ProgressBar } from '@/components/ui/progress-bar'
import { WatchlistButton } from './watchlist-button'
import { useHistory, useHydrated } from '@/hooks/use-local'
import { formatDate, formatDuration, truncate } from '@/utils/format'

export function EpisodeCard({
  episode,
  priority,
  storyline,
  sizes,
  className = '',
}: {
  episode: Card
  priority?: boolean
  /** When rendered inside a storyline, watch links keep the storyline context for prev/next. */
  storyline?: string
  sizes?: string
  className?: string
}) {
  const history = useHistory()
  const hydrated = useHydrated()
  const h = hydrated ? history[episode.episodeNumber] : undefined
  const progress = h && !h.c && h.d > 0 ? h.p / h.d : 0
  const watchHref = `/watch/${episode.episodeNumber}${storyline ? `?storyline=${storyline}` : ''}`

  return (
    <motion.article
      className={`group relative ${className}`}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="relative border border-line transition-colors duration-500 group-hover:border-gold/55">
        <Thumb
          episodeNumber={episode.episodeNumber}
          thumbnailUrl={episode.thumbnailUrl}
          videoId={episode.primaryVideoId}
          alt={`Episode ${episode.episodeNumber}: ${episode.title}`}
          priority={priority}
          sizes={sizes}
          className="aspect-video"
          imageClassName="transition-transform duration-[900ms] ease-(--ease-noir) group-hover:scale-[1.045]"
        />
        {/* Top badges */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-2.5">
          <span className="bg-noir/70 px-2 py-1 font-sans text-[0.6rem] uppercase tracking-(--tracking-tight-label) text-ivory backdrop-blur-sm">
            {formatDuration(episode.duration)}
          </span>
          {h?.c && (
            <span className="flex items-center gap-1 bg-gold px-2 py-1 font-sans text-[0.6rem] font-medium uppercase tracking-(--tracking-tight-label) text-noir">
              <Check className="size-3" strokeWidth={2} /> Watched
            </span>
          )}
        </div>
        {/* Quick watch (revealed on hover) */}
        <Link prefetch={false}
          href={watchHref}
          aria-label={`Quick watch episode ${episode.episodeNumber}`}
          className="absolute inset-0 z-10 flex items-center justify-center opacity-0 transition-opacity duration-500 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <span className="flex items-center gap-2 border border-ivory/40 bg-noir/70 px-4 py-2.5 font-sans text-[0.62rem] uppercase tracking-(--tracking-tight-label) text-ivory backdrop-blur-sm transition-colors hover:border-gold hover:text-gold">
            <Play className="size-3.5" fill="currentColor" strokeWidth={0} /> {progress > 0 ? 'Resume' : 'Quick watch'}
          </span>
        </Link>
        <div className="absolute bottom-2.5 right-2.5 z-20 opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 [&:has([aria-pressed=true])]:opacity-100">
          <WatchlistButton episodeNumber={episode.episodeNumber} variant="icon" />
        </div>
        {progress > 0 && <ProgressBar value={progress} className="absolute inset-x-0 bottom-0 z-10" />}
      </div>

      <div className="pt-4">
        <p className="meta">
          <span className="text-gold">Ep. {episode.episodeNumber.toLocaleString('en-IN')}</span>
          <span className="mx-2 text-muted">·</span>
          {formatDate(episode.releaseDate)}
        </p>
        <h3 className="mt-2 font-display text-[1.15rem] leading-snug text-ivory">
          <Link prefetch={false} href={`/episode/${episode.episodeNumber}`} className="line-clamp-2 transition-colors duration-300 after:absolute after:inset-0 hover:text-gold">
            {episode.title}
          </Link>
        </h3>
        {episode.description && (
          <p className="mt-2 line-clamp-2 max-h-0 overflow-hidden text-[0.8rem] leading-relaxed text-stone opacity-0 transition-all duration-500 group-hover:max-h-12 group-hover:opacity-100">
            {truncate(episode.description, 140)}
          </p>
        )}
      </div>
    </motion.article>
  )
}
