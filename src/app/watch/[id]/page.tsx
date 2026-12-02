import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ListVideo } from 'lucide-react'
import { getAdjacent, getEpisode, getRelated, getStoryline, getStorylineEpisodes } from '@/services/catalog'
import { WatchPlayer } from '@/components/player/watch-player'
import { EpisodePager } from '@/components/episodes/episode-pager'
import { CollectionRow } from '@/components/home/collection-row'
import { StorylineStrip } from '@/components/storylines/storyline-strip'
import { WatchlistButton } from '@/components/episodes/watchlist-button'
import { formatDate, formatDuration, truncate, youtubeThumb } from '@/utils/format'
import type { EpisodeCard } from '@/types'

const parseId = (id: string) => (/^\d{1,6}$/.test(id) ? Number(id) : null)

export async function generateMetadata({ params }: PageProps<'/watch/[id]'>): Promise<Metadata> {
  const n = parseId((await params).id)
  const ep = n ? await getEpisode(n) : null
  if (!ep) return { title: 'Episode not found' }
  return {
    title: `Watch Episode ${ep.episodeNumber} · ${ep.title}`,
    description: truncate(ep.description || `Watch TMKOC episode ${ep.episodeNumber}.`, 160),
    alternates: { canonical: `/episode/${ep.episodeNumber}` },
    openGraph: { images: ep.primaryVideoId || ep.thumbnailUrl ? [{ url: ep.thumbnailUrl || youtubeThumb(ep.primaryVideoId) }] : undefined },
  }
}

/**
 * Watch page. Uses ONLY the stored video IDs — opening an episode never triggers a
 * YouTube Data API request; playback goes straight to the official IFrame player.
 */
export default async function WatchPage({ params, searchParams }: PageProps<'/watch/[id]'>) {
  const n = parseId((await params).id)
  const ep = n ? await getEpisode(n) : null
  if (!ep) notFound()
  const sp = await searchParams
  const requested = typeof sp.storyline === 'string' && /^[a-z0-9-]+$/.test(sp.storyline) ? sp.storyline : null
  const storySlug = requested ?? ep.storylineId
  const [storyline, storyEpisodes, adjacent, related] = await Promise.all([
    storySlug ? getStoryline(storySlug) : Promise.resolve(null),
    storySlug ? getStorylineEpisodes(storySlug) : Promise.resolve([] as EpisodeCard[]),
    getAdjacent(ep.episodeNumber),
    getRelated(ep, 12),
  ])
  // Storyline context overrides global chronology for prev/next (only when explicitly requested).
  const inStory = Boolean(requested && storyline && storyEpisodes.some((e) => e.episodeNumber === ep.episodeNumber))
  const idx = storyEpisodes.findIndex((e) => e.episodeNumber === ep.episodeNumber)
  const prev = inStory ? (storyEpisodes[idx - 1] ?? null) : adjacent.prev
  const next = inStory ? (storyEpisodes[idx + 1] ?? null) : adjacent.next
  const navQuery = inStory ? `?storyline=${storyline!.slug}` : ''
  const videoIds = [ep.primaryVideoId, ...ep.alternativeVideoIds].filter(Boolean)

  return (
    <div className="pt-24 sm:pt-28">
      <div className="mx-auto w-full max-w-[min(100%,calc((100svh-12rem)*16/9+4rem))] px-0 sm:px-8 lg:px-12">
        <WatchPlayer
          key={ep.episodeNumber}
          episodeNumber={ep.episodeNumber}
          title={ep.title}
          duration={ep.duration}
          storylineId={ep.storylineId}
          videoIds={videoIds}
          prev={prev}
          next={next}
          navQuery={navQuery}
        />
      </div>

      <div className="page mt-10 grid gap-10 lg:grid-cols-[1fr_auto] lg:items-start">
        <div>
          <p className="meta">
            <span className="text-gold">Episode {ep.episodeNumber.toLocaleString('en-IN')}</span>
            <span className="mx-2 text-muted">·</span>
            {formatDate(ep.releaseDate)}
            <span className="mx-2 text-muted">·</span>
            {formatDuration(ep.duration)}
          </p>
          <h1 className="mt-3 font-display text-[2rem] leading-tight text-ivory sm:text-[2.75rem]">{ep.title}</h1>
          {ep.description && <p className="mt-4 max-w-3xl text-sm leading-relaxed text-stone">{truncate(ep.description, 420)}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <WatchlistButton episodeNumber={ep.episodeNumber} />
          <Link href={`/episode/${ep.episodeNumber}`} className="btn btn-outline">Details &amp; comments</Link>
        </div>
      </div>

      {storyline && storyEpisodes.length > 1 && (
        <section className="page mt-14" aria-labelledby="story-nav">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2 flex items-center gap-2"><ListVideo className="size-3.5" strokeWidth={1.25} /> Storyline</p>
              <h2 id="story-nav" className="font-display text-2xl italic text-ivory">
                <Link href={`/storyline/${storyline.slug}`} className="hover:text-gold">{storyline.title}</Link>
                {idx >= 0 && <span className="ml-3 meta not-italic">Part {idx + 1} of {storyEpisodes.length}</span>}
              </h2>
            </div>
            {!inStory && idx >= 0 && (
              <Link href={`/watch/${ep.episodeNumber}?storyline=${storyline.slug}`} className="meta hover:text-gold">Follow storyline order →</Link>
            )}
          </div>
          <StorylineStrip slug={storyline.slug} episodes={storyEpisodes} current={ep.episodeNumber} />
        </section>
      )}

      <div className="page mt-14">
        <EpisodePager prev={prev} next={next} base="watch" query={navQuery} />
      </div>
      <CollectionRow eyebrow="Keep watching" title="Related Episodes" episodes={related} />
    </div>
  )
}
