import { getClassics, getFeatured, getLatest, getMostWatched, getPopular, getStats, listStorylines } from '@/services/catalog'
import { Hero } from '@/components/home/hero'
import { CollectionRow } from '@/components/home/collection-row'
import { ContinueWatchingRow, RecommendedRow, WatchlistRow } from '@/components/home/personal-rows'
import { RandomEpisode } from '@/components/home/random-episode'
import { Carousel } from '@/components/home/carousel'
import { StorylineCard } from '@/components/storylines/storyline-card'
import { SectionHeading } from '@/components/ui/section-heading'
import { Reveal } from '@/components/ui/reveal'
import { EmptyState } from '@/components/ui/empty-state'

export const revalidate = 300

export default async function HomePage() {
  const [featured, stats, latest, popular, classics, mostWatched, storylines] = await Promise.all([
    getFeatured(),
    getStats(),
    getLatest(16),
    getPopular(16),
    getClassics(16),
    getMostWatched(16),
    listStorylines(),
  ])

  if (!featured) {
    return (
      <div className="page pt-40">
        <EmptyState
          title="The reels are still being loaded"
          body="No episodes are in the database yet. Run `npm run youtube:sync` and `npm run episodes:import` (see README)."
        />
      </div>
    )
  }

  const popularStorylines = [...storylines].sort((a, b) => b.episodeCount - a.episodeCount).slice(0, 10)

  return (
    <>
      <Hero episode={featured} totalEpisodes={stats.totalEpisodes} />
      <ContinueWatchingRow />
      <CollectionRow eyebrow="Fresh from the projector" title="Latest Episodes" episodes={latest} href="/episodes?sort=newest" />
      <RecommendedRow />
      <CollectionRow eyebrow="Most viewed on YouTube" title="Popular Episodes" episodes={popular} href="/episodes?sort=most-watched" />
      {popularStorylines.length > 0 && (
        <Reveal as="section" className="page mt-20 sm:mt-28">
          <SectionHeading eyebrow="Binge the arcs" title="Popular Storylines" href="/storylines" />
          <Carousel label="Popular Storylines" itemClassName="w-[66vw] sm:w-[36vw] lg:w-[24vw] xl:w-[18rem]">
            {popularStorylines.map((s) => (
              <StorylineCard key={s.slug} storyline={s} />
            ))}
          </Carousel>
        </Reveal>
      )}
      <CollectionRow eyebrow="Where it all began" title={<>Classic <em className="text-gold">Episodes</em></>} episodes={classics} href="/episodes?sort=oldest" />
      <CollectionRow eyebrow="Fans keep coming back" title="Most Watched Here" episodes={mostWatched} href="/episodes?sort=most-watched" />
      <WatchlistRow />
      <RandomEpisode total={stats.totalEpisodes} />
    </>
  )
}
