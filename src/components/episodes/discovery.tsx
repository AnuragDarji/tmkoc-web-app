'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Search, Shuffle, SlidersHorizontal, X } from 'lucide-react'
import type { EpisodeCard as Card, Paginated, SortKey, WatchedFilter } from '@/types'
import { EpisodeGrid } from './episode-grid'
import { GridSkeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { useHistory, useHydrated } from '@/hooks/use-local'
import { buildRanges, parseRange } from '@/lib/episode-range'

export interface Filters {
  q: string
  year: string
  storyline: string
  /** Episode-number range "4801-4900", or '' for all. */
  range: string
  status: WatchedFilter
  sort: SortKey
  seed: number
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'unwatched', label: 'Unwatched First' },
  { value: 'most-watched', label: 'Most Watched' },
  { value: 'longest', label: 'Longest First' },
  { value: 'shuffle', label: 'Random Shuffle' },
]

const LIMIT = 24
/** Horizontally scrolling strip of episode-number range chips. */
function RangeStrip({ value, lastEpisode, onChange }: { value: string; lastEpisode: number; onChange: (v: string) => void }) {
  const ranges = useMemo(() => buildRanges(lastEpisode), [lastEpisode])
  const track = useRef<HTMLDivElement>(null)
  // Keep the selected chip in view (e.g. after loading /episodes?range=1201-1300).
  useEffect(() => {
    const el = track.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    el?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [value])
  const scroll = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' })
  const chip = (active: boolean) =>
    `shrink-0 min-h-9 border px-4 text-[0.65rem] uppercase tabular-nums tracking-(--tracking-tight-label) transition-colors ${
      active ? 'border-gold bg-gold text-noir' : 'border-line text-stone hover:border-gold hover:text-ivory'
    }`
  if (lastEpisode < 1) return null
  return (
    <div className="mt-4 flex items-center gap-2">
      <button type="button" className="btn-icon hidden size-9 shrink-0 sm:inline-flex" aria-label="Scroll episode ranges left" onClick={() => scroll(-1)}>
        <ChevronLeft className="size-4" strokeWidth={1.25} />
      </button>
      <div ref={track} className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto scroll-smooth" role="radiogroup" aria-label="Episode number range">
        <button type="button" role="radio" aria-checked={!value} onClick={() => onChange('')} className={chip(!value)}>
          All
        </button>
        {ranges.map((r) => (
          <button key={r.value} type="button" role="radio" aria-checked={value === r.value} onClick={() => onChange(r.value)} className={chip(value === r.value)}>
            {r.label}
          </button>
        ))}
      </div>
      <button type="button" className="btn-icon hidden size-9 shrink-0 sm:inline-flex" aria-label="Scroll episode ranges right" onClick={() => scroll(1)}>
        <ChevronRight className="size-4" strokeWidth={1.25} />
      </button>
    </div>
  )
}

function toUrl(f: Filters) {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.year) p.set('year', f.year)
  if (f.storyline) p.set('storyline', f.storyline)
  if (f.range) p.set('range', f.range)
  if (f.status !== 'all') p.set('status', f.status)
  if (f.sort !== 'newest') p.set('sort', f.sort)
  if (f.sort === 'shuffle') p.set('seed', String(f.seed))
  const s = p.toString()
  return s ? `/episodes?${s}` : '/episodes'
}

export function Discovery({
  initialFilters,
  initialPage,
  years,
  storylines,
  lastEpisode,
}: {
  initialFilters: Filters
  initialPage: Paginated<Card> | null
  years: number[]
  /** Latest episode number; looked up automatically when not passed. */
  lastEpisode?: number
  storylines: { slug: string; title: string }[]
}) {
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [qInput, setQInput] = useState(initialFilters.q)
  const [panelOpen, setPanelOpen] = useState(false)
  // Latest episode number for the range chips. When the page does not pass `lastEpisode`,
  // ask the API for the newest episode so the chips (4801–4900, 4701–4800 …) still appear.
  const [fetchedLatest, setFetchedLatest] = useState(0)
  const hasProp = Boolean(lastEpisode && lastEpisode > 0)
  useEffect(() => {
    if (hasProp) return
    const ctrl = new AbortController()
    fetch('/api/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sort: 'newest', page: 1, limit: 1 }),
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: { episodeNumber?: number }[] } | null) => {
        const n = d?.items?.[0]?.episodeNumber
        if (n && n > 0) setFetchedLatest(n)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [hasProp])
  const latest = hasProp ? (lastEpisode as number) : fetchedLatest
  const history = useHistory()
  const hydrated = useHydrated()

  const needsWatched = filters.status !== 'all' || filters.sort === 'unwatched'
  const watched = useMemo(
    () => (hydrated ? Object.entries(history).filter(([, h]) => h.c).map(([n]) => Number(n)) : []),
    [history, hydrated],
  )
  const queryKey = JSON.stringify({ ...filters, watched: needsWatched ? watched : null })
  const initialKey = JSON.stringify({ ...initialFilters, watched: null })

  const [state, setState] = useState<{ key: string; items: Card[]; page: number; totalPages: number; total: number; loading: boolean; error: boolean }>(() =>
    initialPage
      ? { key: initialKey, items: initialPage.items, page: 1, totalPages: initialPage.totalPages, total: initialPage.total, loading: false, error: false }
      : { key: '', items: [], page: 0, totalPages: 1, total: 0, loading: true, error: false },
  )

  const fetchPage = useCallback(
    async (page: number, key: string, signal?: AbortSignal) => {
      const range = parseRange(filters.range)
      const body = {
        q: filters.q || undefined,
        from: range?.from,
        to: range?.to,
        year: filters.year ? Number(filters.year) : undefined,
        storyline: filters.storyline || undefined,
        sort: filters.sort,
        seed: filters.seed,
        watchedFilter: filters.status,
        watched: needsWatched ? watched : [],
        page,
        limit: LIMIT,
      }
      const res = await fetch('/api/episodes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as Paginated<Card>
      setState((s) => ({
        key,
        items: page === 1 ? data.items : [...(s.key === key ? s.items : []), ...data.items],
        page,
        totalPages: data.totalPages,
        total: data.total,
        loading: false,
        error: false,
      }))
    },
    [filters, needsWatched, watched],
  )

  // Wait for hydration before watched-dependent queries (LocalStorage isn't available on the server).
  const ready = hydrated || !needsWatched
  useEffect(() => {
    if (!ready || state.key === queryKey) return
    const ctrl = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show skeleton while the new query loads
    setState((s) => ({ ...s, loading: true, error: false }))
    fetchPage(1, queryKey, ctrl.signal).catch((e) => {
      if ((e as Error).name !== 'AbortError') setState((s) => ({ ...s, key: queryKey, loading: false, error: true }))
    })
    return () => ctrl.abort()
  }, [queryKey, ready, fetchPage, state.key])

  useEffect(() => {
    window.history.replaceState(null, '', toUrl(filters))
  }, [filters])

  // Debounced text search
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === qInput.trim() ? f : { ...f, q: qInput.trim() })), 300)
    return () => clearTimeout(t)
  }, [qInput])

  const loadMore = useCallback(() => {
    if (state.loading || state.page >= state.totalPages || state.key !== queryKey) return
    setState((s) => ({ ...s, loading: true }))
    fetchPage(state.page + 1, queryKey).catch(() => setState((s) => ({ ...s, loading: false, error: true })))
  }, [state, queryKey, fetchPage])

  // Infinite scroll sentinel
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: '800px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [loadMore])

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))
  const activeCount = [filters.year, filters.storyline, filters.status !== 'all' ? 'x' : ''].filter(Boolean).length
  const showSkeleton = state.key !== queryKey || (state.loading && state.page === 0)

  const selectCls = 'field appearance-none bg-[length:10px] bg-[right_1rem_center] bg-no-repeat pr-10 text-xs uppercase tracking-(--tracking-tight-label)'
  const chevron = { backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23CBB68B' fill='none'/%3E%3C/svg%3E\")" }

  // Mobile: lock page scroll behind the filter sheet and let Escape close it.
  useEffect(() => {
    if (!panelOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanelOpen(false)
    window.addEventListener('keydown', onKey)
    const prev = document.documentElement.style.overflow
    if (window.matchMedia('(max-width: 639px)').matches) document.documentElement.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.documentElement.style.overflow = prev
    }
  }, [panelOpen])

  const yearSelect = (
    <select aria-label="Filter by release year" value={filters.year} onChange={(e) => set({ year: e.target.value })} className={selectCls} style={chevron}>
      <option value="">All years</option>
      {years.map((y) => (
        <option key={y} value={y}>
          {y}
        </option>
      ))}
    </select>
  )
  const storylineSelect = (
    <select aria-label="Filter by storyline" value={filters.storyline} onChange={(e) => set({ storyline: e.target.value })} className={selectCls} style={chevron}>
      <option value="">All storylines</option>
      {storylines.map((s) => (
        <option key={s.slug} value={s.slug}>
          {s.title}
        </option>
      ))}
    </select>
  )
  const statusToggle = (
    <div className="grid grid-cols-3 border border-line" role="radiogroup" aria-label="Watched status">
      {(['all', 'unwatched', 'watched'] as WatchedFilter[]).map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={filters.status === s}
          onClick={() => set({ status: s })}
          className={`min-h-11 text-[0.65rem] uppercase tracking-(--tracking-tight-label) transition-colors ${filters.status === s ? 'bg-gold text-noir' : 'text-stone hover:bg-hover hover:text-ivory'}`}
        >
          {s}
        </button>
      ))}
    </div>
  )

  return (
    <div className="page">
      {/* Controls */}
      <div className="sticky top-16 z-30 -mx-5 border-b border-line bg-noir/90 px-5 py-4 backdrop-blur-md sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 flex-1 basis-64">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-gold" strokeWidth={1.25} />
            <input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search by episode number or title"
              className="field pl-11"
              aria-label="Search episodes by number or title"
              type="search"
            />
          </label>
          <select aria-label="Sort episodes" value={filters.sort} onChange={(e) => set({ sort: e.target.value as SortKey, seed: e.target.value === 'shuffle' ? Math.floor(Math.random() * 1e9) : filters.seed })} className={`${selectCls} w-auto min-w-48`} style={chevron}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          {filters.sort === 'shuffle' && (
            <button type="button" className="btn-icon" aria-label="Reshuffle" title="Reshuffle" onClick={() => set({ seed: Math.floor(Math.random() * 1e9) })}>
              <Shuffle className="size-4" strokeWidth={1.25} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            aria-expanded={panelOpen}
            aria-haspopup="dialog"
            aria-label={activeCount ? `Filters, ${activeCount} active` : 'Filters'}
            className={`btn btn-outline relative size-11 shrink-0 rounded-full px-0 sm:w-auto sm:rounded-none sm:px-6 ${activeCount ? 'border-gold text-gold' : ''}`}
          >
            <SlidersHorizontal className="size-4" strokeWidth={1.25} />
            <span className="hidden sm:inline">Filters{activeCount ? ` · ${activeCount}` : ''}</span>
            {activeCount > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-gold text-[0.6rem] font-semibold leading-none text-noir sm:hidden">{activeCount}</span>
            )}
          </button>
        </div>
        {panelOpen && (
          <div className="mt-4 hidden gap-3 sm:grid sm:grid-cols-3">
            {yearSelect}
            {storylineSelect}
            {statusToggle}
          </div>
        )}
        <RangeStrip value={filters.range} lastEpisode={latest} onChange={(range) => set({ range })} />
      </div>

      {panelOpen &&
        createPortal(
          <div className="fixed inset-0 z-[60] sm:hidden" role="dialog" aria-modal="true" aria-label="Filter episodes">
            <button type="button" aria-label="Close filters" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setPanelOpen(false)} />
            <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col border-t border-line-strong bg-noir-2 pb-[env(safe-area-inset-bottom)]">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-display text-xl italic text-ivory">Filters{activeCount ? ` · ${activeCount}` : ''}</h2>
                <button type="button" className="btn-icon rounded-full" aria-label="Close filters" onClick={() => setPanelOpen(false)}>
                  <X className="size-4" strokeWidth={1.25} />
                </button>
              </div>
              <div className="grid gap-5 overflow-y-auto p-5">
                <div className="grid gap-2">
                  <span className="meta">Release year</span>
                  {yearSelect}
                </div>
                <div className="grid gap-2">
                  <span className="meta">Storyline</span>
                  {storylineSelect}
                </div>
                <div className="grid gap-2">
                  <span className="meta">Status</span>
                  {statusToggle}
                </div>
              </div>
              <div className="flex gap-3 border-t border-line p-5">
                <button type="button" className="btn btn-outline flex-1" disabled={!activeCount} onClick={() => set({ year: '', storyline: '', status: 'all' })}>
                  Reset
                </button>
                <button type="button" className="btn btn-gold flex-1" onClick={() => setPanelOpen(false)}>
                  {showSkeleton ? 'Show results' : `Show ${state.total.toLocaleString('en-IN')}`}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      <div className="flex items-center justify-between py-6">
        <p className="meta" aria-live="polite">
          {showSkeleton ? 'Loading…' : `${state.total.toLocaleString('en-IN')} episode${state.total === 1 ? '' : 's'}`}
          {filters.range && !showSkeleton && <> · Ep. {filters.range.replace('-', '–')}</>}
          {filters.q && !showSkeleton && <> for “{filters.q}”</>}
        </p>
        {(activeCount > 0 || filters.q || filters.range) && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 meta hover:text-gold"
            onClick={() => {
              setQInput('')
              setFilters({ ...initialFilters, q: '', year: '', storyline: '', range: '', status: 'all', sort: filters.sort })
            }}
          >
            <X className="size-3" /> Clear filters
          </button>
        )}
      </div>

      {showSkeleton ? (
        <GridSkeleton count={8} />
      ) : state.error && !state.items.length ? (
        <EmptyState title="The projector jammed" body="We couldn't load episodes just now. Please try again." />
      ) : state.items.length === 0 ? (
        <EmptyState
          title="No episodes found"
          body={filters.status === 'watched' ? 'You haven’t completed any episodes matching these filters yet.' : 'Try a different number, title or filter.'}
        />
      ) : (
        <>
          <EpisodeGrid episodes={state.items} />
          <div ref={sentinel} className="mt-16 flex flex-col items-center gap-4">
            {state.page < state.totalPages ? (
              <button type="button" onClick={loadMore} disabled={state.loading} className="btn btn-outline">
                {state.loading ? 'Loading…' : 'Load more episodes'}
              </button>
            ) : (
              <p className="meta">End of the reel · {state.total.toLocaleString('en-IN')} episodes</p>
            )}
            {state.error && <p className="text-sm text-danger">Couldn’t load more — try again.</p>}
          </div>
        </>
      )}
    </div>
  )
}