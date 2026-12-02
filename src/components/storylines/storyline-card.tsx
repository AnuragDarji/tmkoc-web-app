'use client'
import Image from 'next/image'
import Link from 'next/link'
import { motion } from 'framer-motion'
import type { StorylineSummary } from '@/lib/data/repository'
import { Plate } from '@/components/ui/thumb'
import { ProgressBar } from '@/components/ui/progress-bar'
import { useHistory, useHydrated } from '@/hooks/use-local'

export type StorylineCardData = Pick<StorylineSummary, 'slug' | 'title' | 'description' | 'coverImage' | 'fallbackCover' | 'startEpisode' | 'endEpisode' | 'episodeCount' | 'episodeIds' | 'category'>

export function StorylineCard({ storyline }: { storyline: StorylineCardData }) {
  const history = useHistory()
  const hydrated = useHydrated()
  const watched = hydrated ? storyline.episodeIds.filter((n) => history[n]?.c).length : 0
  const cover = storyline.coverImage || storyline.fallbackCover
  return (
    <motion.article className="group relative" whileHover={{ y: -4 }} transition={{ duration: 0.4 }}>
      <div className="vignette relative aspect-[4/5] overflow-hidden border border-line transition-colors duration-500 group-hover:border-gold/55">
        {cover ? (
          <Image src={cover} alt="" fill sizes="(max-width: 640px) 80vw, 25vw" className="object-cover transition-transform duration-[900ms] group-hover:scale-[1.05]" />
        ) : (
          <Plate episodeNumber={storyline.startEpisode} />
        )}
        <div className="absolute inset-x-0 bottom-0 z-10 p-5">
          <p className="meta text-gold">
            Ep. {storyline.startEpisode}–{storyline.endEpisode} · {storyline.episodeCount} episodes
          </p>
          <h3 className="mt-2 font-display text-2xl leading-tight text-ivory">
            <Link prefetch={false} href={`/storyline/${storyline.slug}`} className="after:absolute after:inset-0 hover:text-gold">
              {storyline.title}
            </Link>
          </h3>
          {watched > 0 && (
            <div className="mt-4">
              <ProgressBar value={watched / Math.max(1, storyline.episodeCount)} />
              <p className="meta mt-2">
                {watched}/{storyline.episodeCount} watched
              </p>
            </div>
          )}
        </div>
      </div>
    </motion.article>
  )
}
