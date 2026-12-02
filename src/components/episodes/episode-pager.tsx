import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { EpisodeCard } from '@/types'

/** Previous / next navigation (global chronology or within a storyline). */
export function EpisodePager({ prev, next, base = 'episode', query = '' }: { prev: EpisodeCard | null; next: EpisodeCard | null; base?: 'episode' | 'watch'; query?: string }) {
  return (
    <nav aria-label="Episode navigation" className="grid grid-cols-2 border-y border-line">
      {prev ? (
        <Link href={`/${base}/${prev.episodeNumber}${query}`} className="group flex min-h-24 flex-col justify-center gap-1.5 border-r border-line py-5 pr-4 transition-colors hover:bg-hover sm:px-6">
          <span className="flex items-center gap-2 meta group-hover:text-gold">
            <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-1" strokeWidth={1.25} /> Previous · Ep. {prev.episodeNumber}
          </span>
          <span className="line-clamp-1 font-display text-lg text-ivory">{prev.title}</span>
        </Link>
      ) : (
        <span className="border-r border-line py-5 meta text-muted sm:px-6">The first episode</span>
      )}
      {next ? (
        <Link href={`/${base}/${next.episodeNumber}${query}`} className="group flex min-h-24 flex-col items-end justify-center gap-1.5 py-5 pl-4 text-right transition-colors hover:bg-hover sm:px-6">
          <span className="flex items-center gap-2 meta group-hover:text-gold">
            Next · Ep. {next.episodeNumber} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" strokeWidth={1.25} />
          </span>
          <span className="line-clamp-1 font-display text-lg text-ivory">{next.title}</span>
        </Link>
      ) : (
        <span className="py-5 text-right meta text-muted sm:px-6">Latest episode</span>
      )}
    </nav>
  )
}
