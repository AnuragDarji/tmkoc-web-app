import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCharacters, getStoryline, getStorylineEpisodes } from '@/services/catalog'
import { StorylineActions } from '@/components/storylines/storyline-actions'
import { EpisodeGrid } from '@/components/episodes/episode-grid'
import { Plate } from '@/components/ui/thumb'
import { EmptyState } from '@/components/ui/empty-state'
import { formatDuration, truncate } from '@/utils/format'

export const revalidate = 300

/** Pre-render nothing at build time; pages are generated on first request and cached (ISR). */
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: PageProps<'/storyline/[id]'>): Promise<Metadata> {
  const s = await getStoryline((await params).id)
  if (!s) return { title: 'Storyline not found' }
  return {
    title: `${s.title} · Storyline`,
    description: truncate(s.description || `Episodes ${s.startEpisode}–${s.endEpisode}`, 160),
    alternates: { canonical: `/storyline/${s.slug}` },
    openGraph: { images: s.coverImage || s.fallbackCover ? [{ url: s.coverImage || s.fallbackCover }] : undefined },
  }
}

export default async function StorylinePage({ params }: PageProps<'/storyline/[id]'>) {
  const slug = (await params).id
  if (!/^[a-z0-9-]+$/.test(slug)) notFound()
  const s = await getStoryline(slug)
  if (!s) notFound()
  const [episodes, characters] = await Promise.all([getStorylineEpisodes(slug), getCharacters(s.characterIds)])
  const runtime = episodes.reduce((sum, e) => sum + e.duration, 0)
  const cover = s.coverImage || s.fallbackCover

  return (
    <>
      <header className="relative isolate overflow-hidden pt-32 sm:pt-40">
        <div className="absolute inset-0 -z-10 opacity-40">
          {cover ? <Image src={cover} alt="" fill priority sizes="100vw" className="object-cover blur-[2px]" /> : <Plate episodeNumber={s.startEpisode} />}
        </div>
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#0e0d0b_8%,rgba(14,13,11,0.75)_60%,rgba(14,13,11,0.9)_100%)]" />
        <div className="page pb-14">
          <nav className="meta mb-8" aria-label="Breadcrumb">
            <Link href="/storylines" className="hover:text-gold">Storylines</Link> <span className="text-muted">/</span> <span className="text-ivory">{s.title}</span>
          </nav>
          {s.category && <p className="eyebrow mb-4">{s.category}</p>}
          <h1 className="max-w-4xl font-display text-[2.6rem] leading-[1.03] text-ivory sm:text-[4.25rem]">{s.title}</h1>
          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
            {[
              ['Episodes', String(s.episodeCount)],
              ['Starts', `Ep. ${s.startEpisode}`],
              ['Ends', `Ep. ${s.endEpisode}`],
              ['Runtime', runtime ? formatDuration(runtime) : '—'],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="meta text-muted">{k}</dt>
                <dd className="mt-1 font-display text-2xl text-ivory">{v}</dd>
              </div>
            ))}
          </dl>
          {s.description && <p className="mt-8 max-w-2xl text-[0.95rem] leading-relaxed text-stone">{s.description}</p>}
          {characters.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {characters.map((c) => (
                <li key={c.slug}>
                  <Link href={`/character/${c.slug}`} className="inline-flex min-h-9 items-center border border-line px-3 text-xs text-stone hover:border-gold hover:text-ivory">{c.name}</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-10">
            <StorylineActions slug={s.slug} episodeIds={episodes.map((e) => e.episodeNumber)} />
          </div>
        </div>
        <div className="page"><div className="hairline" /></div>
      </header>
      <section className="page mt-14" aria-labelledby="arc-episodes">
        <h2 id="arc-episodes" className="eyebrow mb-8">Chronological episode list</h2>
        {episodes.length ? <EpisodeGrid episodes={episodes} storyline={s.slug} /> : <EmptyState title="No episodes assigned yet" />}
      </section>
    </>
  )
}
