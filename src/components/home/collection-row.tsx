import type { EpisodeCard as Card } from '@/types'
import { SectionHeading } from '@/components/ui/section-heading'
import { Reveal } from '@/components/ui/reveal'
import { EpisodeCard } from '@/components/episodes/episode-card'
import { Carousel } from './carousel'

/** Server-rendered collection rail. Renders nothing when there is no data. */
export function CollectionRow({ eyebrow, title, episodes, href }: { eyebrow: string; title: React.ReactNode; episodes: Card[]; href?: string }) {
  if (!episodes.length) return null
  return (
    <Reveal as="section" className="page mt-20 sm:mt-28">
      <SectionHeading eyebrow={eyebrow} title={title} href={href} />
      <Carousel label={typeof title === 'string' ? title : eyebrow}>
        {episodes.map((e) => (
          <EpisodeCard key={e.episodeNumber} episode={e} />
        ))}
      </Carousel>
    </Reveal>
  )
}
