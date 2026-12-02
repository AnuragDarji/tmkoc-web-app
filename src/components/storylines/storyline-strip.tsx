'use client'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import type { EpisodeCard } from '@/types'
import { useHistory, useHydrated } from '@/hooks/use-local'

/** Compact chronological navigator for the episodes of a storyline. */
export function StorylineStrip({ slug, episodes, current }: { slug: string; episodes: EpisodeCard[]; current: number }) {
  const history = useHistory()
  const hydrated = useHydrated()
  const activeRef = useRef<HTMLAnchorElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    // Centre the current part horizontally without scrolling the page vertically.
    const list = listRef.current
    const el = activeRef.current?.parentElement
    if (list && el) list.scrollLeft = el.offsetLeft - list.offsetLeft - list.clientWidth / 2 + el.clientWidth / 2
  }, [current])
  return (
    <ol ref={listRef} className="no-scrollbar relative flex gap-2 overflow-x-auto pb-2">
      {episodes.map((e, i) => {
        const h = hydrated ? history[e.episodeNumber] : undefined
        const active = e.episodeNumber === current
        return (
          <li key={e.episodeNumber} className="shrink-0">
            <Link prefetch={false}
              ref={active ? activeRef : undefined}
              href={`/watch/${e.episodeNumber}?storyline=${slug}`}
              aria-current={active ? 'true' : undefined}
              className={`flex min-h-16 w-44 flex-col justify-center border px-4 py-3 transition-colors ${
                active ? 'border-gold bg-hover' : 'border-line hover:border-gold/50 hover:bg-hover'
              }`}
            >
              <span className={`flex items-center gap-1.5 meta ${active ? 'text-gold' : ''}`}>
                Part {i + 1} · Ep. {e.episodeNumber}
                {h?.c && <Check className="size-3 text-gold" strokeWidth={2} aria-label="watched" />}
              </span>
              <span className="mt-1 line-clamp-1 text-sm text-ivory">{e.title}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
