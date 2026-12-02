'use client'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Info, Play } from 'lucide-react'
import type { Episode } from '@/types'
import { Thumb } from '@/components/ui/thumb'
import { formatDate, formatDuration, truncate } from '@/utils/format'
import { useHistory, useHydrated } from '@/hooks/use-local'

const item = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const } },
}

export function Hero({ episode, totalEpisodes }: { episode: Episode; totalEpisodes: number }) {
  const history = useHistory()
  const hydrated = useHydrated()
  const h = hydrated ? history[episode.episodeNumber] : undefined
  const resume = h && !h.c && h.p > 30

  return (
    <section className="relative isolate flex min-h-[92svh] items-end overflow-hidden" aria-label="Featured episode">
      <motion.div className="absolute inset-0 -z-10" initial={{ scale: 1.08, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 2.2, ease: [0.22, 1, 0.36, 1] }}>
        <Thumb
          episodeNumber={episode.episodeNumber}
          thumbnailUrl={episode.thumbnailUrl}
          videoId={episode.primaryVideoId}
          alt=""
          priority
          hires
          bare
          sizes="100vw"
          className="h-full w-full"
        />
      </motion.div>
      {/* Readability vignettes: black only, no colour gradients */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(14,13,11,0.92)_0%,rgba(14,13,11,0.55)_45%,rgba(14,13,11,0.15)_100%)]" aria-hidden />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#0e0d0b_0%,rgba(14,13,11,0)_45%)]" aria-hidden />
      <div className="absolute inset-x-0 top-0 -z-10 h-40 bg-[linear-gradient(180deg,rgba(14,13,11,0.85),transparent)]" aria-hidden />

      <motion.div className="page pb-16 sm:pb-24" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.12, delayChildren: 0.25 } } }}>
        <motion.div variants={item} className="flex items-center gap-4">
          <span className="eyebrow">{episode.isFeatured ? 'Featured Screening' : 'Latest Screening'}</span>
          <span className="hidden h-px w-16 bg-gold/50 sm:block" />
          <span className="meta hidden sm:inline">{totalEpisodes.toLocaleString('en-IN')} episodes in the collection</span>
        </motion.div>
        <motion.p variants={item} className="mt-8 font-display text-[1.1rem] italic text-gold sm:text-xl">
          Episode {episode.episodeNumber.toLocaleString('en-IN')}
        </motion.p>
        <motion.h1 variants={item} className="mt-2 max-w-4xl font-display text-[2.7rem] leading-[1.02] text-ivory sm:text-[4.25rem] lg:text-[5.5rem]">
          {episode.title}
        </motion.h1>
        <motion.div variants={item} className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 meta">
          <span>{formatDate(episode.releaseDate)}</span>
          <span className="h-3 w-px bg-line-strong" />
          <span>{formatDuration(episode.duration)}</span>
          {episode.storylineId && (
            <>
              <span className="h-3 w-px bg-line-strong" />
              <Link href={`/storyline/${episode.storylineId}`} className="text-gold hover:text-ivory">
                Part of a storyline
              </Link>
            </>
          )}
        </motion.div>
        {episode.description && (
          <motion.p variants={item} className="mt-6 max-w-xl text-[0.95rem] leading-relaxed text-stone">
            {truncate(episode.description, 230)}
          </motion.p>
        )}
        <motion.div variants={item} className="mt-10 flex flex-wrap gap-3">
          <Link href={`/watch/${episode.episodeNumber}`} className="btn btn-gold">
            <Play className="size-3.5" fill="currentColor" strokeWidth={0} />
            {resume ? 'Resume' : 'Watch Now'}
          </Link>
          <Link href={`/episode/${episode.episodeNumber}`} className="btn btn-outline">
            <Info className="size-3.5" strokeWidth={1.25} />
            More Details
          </Link>
        </motion.div>
      </motion.div>
    </section>
  )
}
