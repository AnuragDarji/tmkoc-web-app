import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAdjacent, getCharacters, getEpisode, getRelated, getStoryline } from '@/services/catalog'
import { Thumb } from '@/components/ui/thumb'
import { EpisodeActions } from '@/components/episodes/episode-actions'
import { EpisodePager } from '@/components/episodes/episode-pager'
import { CollectionRow } from '@/components/home/collection-row'
import { Comments } from '@/components/comments/comments'
import { siteConfig } from '@/config/site'
import { communityStatus } from '@/services/community'
import { formatDate, formatDuration, toIsoDuration, truncate, youtubeThumb } from '@/utils/format'

export const revalidate = 300

/** Pre-render nothing at build time; pages are generated on first request and cached (ISR). */
export async function generateStaticParams() {
  return []
}

const parseId = (id: string) => (/^\d{1,6}$/.test(id) ? Number(id) : null)

export async function generateMetadata({ params }: PageProps<'/episode/[id]'>): Promise<Metadata> {
  const n = parseId((await params).id)
  const ep = n ? await getEpisode(n) : null
  if (!ep) return { title: 'Episode not found' }
  const image = ep.thumbnailUrl || youtubeThumb(ep.primaryVideoId)
  return {
    title: `Episode ${ep.episodeNumber} · ${ep.title}`,
    description: truncate(ep.description || `Watch TMKOC episode ${ep.episodeNumber}.`, 160),
    alternates: { canonical: `/episode/${ep.episodeNumber}` },
    openGraph: { type: 'video.episode', title: `Ep. ${ep.episodeNumber} — ${ep.title}`, images: image ? [{ url: image }] : undefined },
  }
}

export default async function EpisodePage({ params }: PageProps<'/episode/[id]'>) {
  const n = parseId((await params).id)
  const ep = n ? await getEpisode(n) : null
  if (!ep) notFound()
  const [adjacent, related, storyline, characters] = await Promise.all([
    getAdjacent(ep.episodeNumber),
    getRelated(ep, 12),
    ep.storylineId ? getStoryline(ep.storylineId) : Promise.resolve(null),
    getCharacters(ep.characterIds),
  ])
  const position = storyline ? storyline.episodeIds.indexOf(ep.episodeNumber) + 1 : 0
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TVEpisode',
    episodeNumber: ep.episodeNumber,
    name: ep.title,
    description: truncate(ep.description, 300),
    datePublished: ep.releaseDate,
    timeRequired: toIsoDuration(ep.duration),
    image: ep.thumbnailUrl || undefined,
    url: `${siteConfig.url}/episode/${ep.episodeNumber}`,
    partOfSeries: { '@type': 'TVSeries', name: 'Taarak Mehta Ka Ooltah Chashmah' },
  }

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <div className="page pt-28 sm:pt-36">
        <nav aria-label="Breadcrumb" className="meta mb-8 flex flex-wrap items-center gap-2">
          <Link href="/episodes" className="hover:text-gold">All Episodes</Link>
          <span className="text-muted">/</span>
          {storyline && (
            <>
              <Link href={`/storyline/${storyline.slug}`} className="hover:text-gold">{storyline.title}</Link>
              <span className="text-muted">/</span>
            </>
          )}
          <span className="text-ivory">Episode {ep.episodeNumber}</span>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
          <Link href={`/watch/${ep.episodeNumber}`} className="group relative block border border-line transition-colors hover:border-gold/60" aria-label={`Watch episode ${ep.episodeNumber}`}>
            <Thumb episodeNumber={ep.episodeNumber} thumbnailUrl={ep.thumbnailUrl} videoId={ep.primaryVideoId} alt={`Still from episode ${ep.episodeNumber}`} priority hires sizes="(max-width: 1024px) 100vw, 58vw" className="aspect-video" imageClassName="transition-transform duration-[1200ms] group-hover:scale-[1.03]" />
            <span className="absolute bottom-5 left-5 z-10 flex items-center gap-3">
              <span className="flex size-14 items-center justify-center rounded-full border border-ivory/40 bg-noir/60 backdrop-blur-sm transition-all duration-500 group-hover:scale-105 group-hover:border-gold">
                <span className="ml-1 border-y-[8px] border-l-[13px] border-y-transparent border-l-ivory group-hover:border-l-gold" />
              </span>
              <span className="meta text-ivory group-hover:text-gold">Play episode</span>
            </span>
          </Link>

          <div className="flex flex-col">
            <p className="font-display text-xl italic text-gold">Episode {ep.episodeNumber.toLocaleString('en-IN')}</p>
            <h1 className="mt-3 font-display text-[2.3rem] leading-[1.05] text-ivory sm:text-[3.2rem]">{ep.title}</h1>
            <dl className="mt-8 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3">
              {[
                ['Released', formatDate(ep.releaseDate)],
                ['Duration', formatDuration(ep.duration)],
                ['Storyline', storyline ? `Part ${position} of ${storyline.episodeCount}` : 'Standalone'],
              ].map(([k, v]) => (
                <div key={k} className="bg-noir px-4 py-4">
                  <dt className="meta text-muted">{k}</dt>
                  <dd className="mt-1.5 text-sm text-ivory">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8">
              <EpisodeActions episodeNumber={ep.episodeNumber} duration={ep.duration} playable={Boolean(ep.primaryVideoId)} />
            </div>
          </div>
        </div>

        <div className="mt-16 grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
          <section aria-labelledby="synopsis">
            <h2 id="synopsis" className="eyebrow mb-5">Synopsis</h2>
            <div className="space-y-4 whitespace-pre-line text-[0.95rem] leading-[1.8] text-stone">{ep.description || 'No description available.'}</div>
          </section>
          <aside className="space-y-10">
            {storyline && (
              <section>
                <h2 className="eyebrow mb-4">Storyline</h2>
                <Link href={`/storyline/${storyline.slug}`} className="group block border border-line p-5 transition-colors hover:border-gold/60 hover:bg-hover">
                  <p className="font-display text-2xl italic text-ivory group-hover:text-gold">{storyline.title}</p>
                  <p className="meta mt-2">Episodes {storyline.startEpisode}–{storyline.endEpisode} · {storyline.episodeCount} parts</p>
                </Link>
              </section>
            )}
            {characters.length > 0 && (
              <section>
                <h2 className="eyebrow mb-4">Characters</h2>
                <ul className="flex flex-wrap gap-2">
                  {characters.map((c) => (
                    <li key={c.slug}>
                      <Link href={`/character/${c.slug}`} className="inline-flex min-h-9 items-center border border-line px-3 text-xs text-stone transition-colors hover:border-gold hover:text-ivory">
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {ep.tags.filter((t) => t !== 'demo').length > 0 && (
              <section>
                <h2 className="eyebrow mb-4">Tags</h2>
                <p className="text-sm text-stone">{ep.tags.filter((t) => t !== 'demo').join(' · ')}</p>
              </section>
            )}
          </aside>
        </div>

        <div className="mt-16">
          <EpisodePager prev={adjacent.prev} next={adjacent.next} />
        </div>
      </div>

      <CollectionRow eyebrow={storyline ? 'From the same storyline' : 'Around this episode'} title="Related Episodes" episodes={related} />

      {siteConfig.commentsEnabled && communityStatus().comments && (
        <div className="page mt-24">
          <Comments episodeId={ep.episodeNumber} />
        </div>
      )}
    </article>
  )
}
