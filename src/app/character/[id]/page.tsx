import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCharacter, listEpisodes, listStorylines } from '@/services/catalog'
import { CharacterPortrait } from '@/components/characters/character-portrait'
import { EpisodeGrid } from '@/components/episodes/episode-grid'
import { EmptyState } from '@/components/ui/empty-state'
import { truncate } from '@/utils/format'

export const revalidate = 300

export async function generateMetadata({ params }: PageProps<'/character/[id]'>): Promise<Metadata> {
  const c = await getCharacter((await params).id)
  if (!c) return { title: 'Character not found' }
  return { title: c.name, description: truncate(c.description, 160), alternates: { canonical: `/character/${c.slug}` } }
}

export default async function CharacterPage({ params, searchParams }: PageProps<'/character/[id]'>) {
  const slug = (await params).id
  if (!/^[a-z0-9-]+$/.test(slug)) notFound()
  const c = await getCharacter(slug)
  if (!c) notFound()
  const sp = await searchParams
  const page = Math.max(1, Number(typeof sp.page === 'string' ? sp.page : 1) || 1)
  const [episodes, storylines] = await Promise.all([listEpisodes({ character: slug, sort: 'newest', page, limit: 24 }), listStorylines()])
  const arcs = storylines.filter((s) => s.characterIds.includes(slug))

  return (
    <>
      <header className="page pt-32 sm:pt-40">
        <nav className="meta mb-10" aria-label="Breadcrumb">
          <Link href="/characters" className="hover:text-gold">Characters</Link> <span className="text-muted">/</span> <span className="text-ivory">{c.name}</span>
        </nav>
        <div className="grid gap-10 md:grid-cols-[18rem_1fr] md:gap-16">
          <div className="relative aspect-[4/5] w-full max-w-72 overflow-hidden border border-line">
            <CharacterPortrait character={c} sizes="(max-width: 768px) 92vw, 18rem" />
          </div>
          <div>
            <p className="eyebrow mb-4">Resident of Gokuldham</p>
            <h1 className="font-display text-[2.6rem] leading-[1.03] text-ivory sm:text-[4rem]">{c.name}</h1>
            <p className="mt-6 max-w-2xl text-[0.95rem] leading-relaxed text-stone">{c.description}</p>
            {c.aliases.length > 0 && <p className="meta mt-6">Also known as · {c.aliases.slice(0, 4).join(' · ')}</p>}
            {arcs.length > 0 && (
              <div className="mt-8">
                <p className="eyebrow mb-3">Associated storylines</p>
                <ul className="flex flex-wrap gap-2">
                  {arcs.map((s) => (
                    <li key={s.slug}>
                      <Link href={`/storyline/${s.slug}`} className="inline-flex min-h-9 items-center border border-line px-3 font-display text-sm italic text-ivory hover:border-gold hover:text-gold">{s.title}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className="hairline mt-14" />
      </header>
      <section className="page mt-12" aria-labelledby="char-eps">
        <h2 id="char-eps" className="eyebrow mb-8">Related episodes · {episodes.total}</h2>
        {episodes.items.length ? (
          <>
            <EpisodeGrid episodes={episodes.items} />
            {episodes.totalPages > 1 && (
              <nav className="mt-14 flex items-center justify-center gap-3" aria-label="Pages">
                {page > 1 ? <Link className="btn btn-outline" href={`/character/${slug}?page=${page - 1}`}>Previous</Link> : <span className="btn btn-outline opacity-30">Previous</span>}
                <span className="meta">Page {page} of {episodes.totalPages}</span>
                {page < episodes.totalPages ? <Link className="btn btn-outline" href={`/character/${slug}?page=${page + 1}`}>Next</Link> : <span className="btn btn-outline opacity-30">Next</span>}
              </nav>
            )}
          </>
        ) : (
          <EmptyState title="No linked episodes yet" body="Episodes are linked automatically when the character is named in an official episode title, or manually with `npm run admin -- character:link`." />
        )}
      </section>
    </>
  )
}
