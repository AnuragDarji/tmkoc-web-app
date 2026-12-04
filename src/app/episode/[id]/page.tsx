import type { Metadata } from 'next'
import { getStats, listEpisodes, listStorylines } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { Discovery, type Filters } from '@/components/episodes/discovery'
import { parseRange } from '@/lib/episode-range'
import type { SortKey, WatchedFilter } from '@/types'

export const metadata: Metadata = {
  title: 'All Episodes',
  description: 'Browse, search and filter every Taarak Mehta Ka Ooltah Chashmah episode by number, range, title, year and storyline.',
  alternates: { canonical: '/episodes' },
}

const SORTS: SortKey[] = ['newest', 'oldest', 'unwatched', 'most-watched', 'longest', 'shuffle']

export default async function EpisodesPage({ searchParams }: PageProps<'/episodes'>) {
  const sp = await searchParams
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
  const sort = (SORTS.includes(one(sp.sort) as SortKey) ? one(sp.sort) : 'newest') as SortKey
  const status = (['watched', 'unwatched'].includes(one(sp.status)) ? one(sp.status) : 'all') as WatchedFilter
  const filters: Filters = {
    q: one(sp.q).slice(0, 120),
    year: /^\d{4}$/.test(one(sp.year)) ? one(sp.year) : '',
    storyline: /^[a-z0-9-]+$/.test(one(sp.storyline)) ? one(sp.storyline) : '',
    range: parseRange(one(sp.range)) ? one(sp.range) : '',
    status,
    sort,
    seed: Number(one(sp.seed)) || 1,
  }
  const range = parseRange(filters.range)
  const watchedDependent = status !== 'all' || sort === 'unwatched'
  const [stats, storylines, firstPage] = await Promise.all([
    getStats(),
    listStorylines(),
    watchedDependent
      ? Promise.resolve(null)
      : listEpisodes({
          q: filters.q || undefined,
          year: filters.year ? Number(filters.year) : undefined,
          storyline: filters.storyline || undefined,
          from: range?.from,
          to: range?.to,
          sort,
          seed: filters.seed,
          page: 1,
          limit: 24,
        }),
  ])

  return (
    <>
      <PageHeader
        eyebrow="The Complete Collection"
        title={
          <>
            Every episode, <em className="text-gold">beautifully</em> catalogued.
          </>
        }
        intro={`${stats.totalEpisodes.toLocaleString('en-IN')} episodes from ${stats.years.at(-1) ?? '—'} to ${stats.years[0] ?? '—'}. Search by number or title, jump to a range of 100, or filter by year, storyline or what you've already watched.`}
      />
      <Discovery
        key={JSON.stringify(filters)}
        initialFilters={filters}
        initialPage={firstPage}
        years={stats.years}
        lastEpisode={stats.lastEpisode}
        storylines={storylines.map((s) => ({ slug: s.slug, title: s.title }))}
      />
    </>
  )
}