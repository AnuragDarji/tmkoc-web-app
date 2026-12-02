import type { EpisodeCard as Card } from '@/types'
import { EpisodeCard } from './episode-card'

export function EpisodeGrid({ episodes, storyline }: { episodes: Card[]; storyline?: string }) {
  return (
    <ul className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {episodes.map((e, i) => (
        <li key={e.episodeNumber}>
          <EpisodeCard episode={e} storyline={storyline} priority={i < 4} sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, (max-width: 1280px) 31vw, 23vw" />
        </li>
      ))}
    </ul>
  )
}
