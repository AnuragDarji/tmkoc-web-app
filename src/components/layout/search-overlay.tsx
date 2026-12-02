'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Search, X } from 'lucide-react'
import { Thumb } from '@/components/ui/thumb'
import { formatDate } from '@/utils/format'

interface Suggestions {
  episodes: { episodeNumber: number; title: string; releaseDate: string; thumbnailUrl: string; primaryVideoId: string }[]
  storylines: { slug: string; title: string; episodeCount: number }[]
  characters: { slug: string; name: string }[]
  total: number
}

const EMPTY: Suggestions = { episodes: [], storylines: [], characters: [], total: 0 }

export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<{ q: string; data: Suggestions }>({ q: '', data: EMPTY })
  const [active, setActive] = useState(-1)
  const trimmed = q.trim()
  const data = trimmed && results.q === trimmed ? results.data : EMPTY
  const loading = Boolean(trimmed) && results.q !== trimmed

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus())
  }, [open])

  useEffect(() => {
    if (!trimmed) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: Suggestions) => {
          setResults({ q: trimmed, data: d })
          setActive(-1)
        })
        .catch(() => {})
    }, 160)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [trimmed])

  const links = [
    ...data.episodes.map((e) => `/episode/${e.episodeNumber}`),
    ...data.storylines.map((s) => `/storyline/${s.slug}`),
    ...data.characters.map((c) => `/character/${c.slug}`),
  ]

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(links.length - 1, a + 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(-1, a - 1))
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (active >= 0 && links[active]) router.push(links[active])
      else if (trimmed) router.push(`/episodes?q=${encodeURIComponent(trimmed)}`)
      onClose()
    }
  }

  let idx = -1
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] overflow-y-auto bg-noir/95 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          role="dialog"
          aria-modal="true"
          aria-label="Search"
          onKeyDown={onKeyDown}
        >
          <div className="page pb-20 pt-8">
            <div className="flex justify-end">
              <button className="btn-icon" aria-label="Close search" onClick={onClose}>
                <X className="size-5" strokeWidth={1.25} />
              </button>
            </div>
            <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.05 }} className="mx-auto mt-8 max-w-4xl">
              <p className="eyebrow mb-6">Search the collection</p>
              <label className="flex items-center gap-4 border-b border-line-strong pb-4 focus-within:border-gold">
                <Search className="size-6 shrink-0 text-gold" strokeWidth={1} />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Episode number, title, storyline…"
                  className="w-full bg-transparent font-display text-3xl italic text-ivory placeholder:text-muted focus:outline-none sm:text-5xl"
                  aria-label="Search episodes"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <div className="mt-3 flex justify-between meta">
                <span>{loading ? 'Searching…' : trimmed ? `${data.total.toLocaleString('en-IN')} episode matches` : 'Try “1500”, “Ep 42” or a title'}</span>
                <span className="hidden sm:inline">↑↓ to move · Enter to open · Esc to close</span>
              </div>

              {trimmed && (
                <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_16rem]">
                  <section aria-label="Episodes">
                    <p className="eyebrow mb-4">Episodes</p>
                    {data.episodes.length === 0 && !loading && <p className="text-sm text-stone">No episodes match “{trimmed}”.</p>}
                    <ul className="divide-y divide-line border-y border-line">
                      {data.episodes.map((e) => {
                        idx++
                        const i = idx
                        return (
                          <li key={e.episodeNumber}>
                            <Link
                              href={`/episode/${e.episodeNumber}`}
                              onClick={onClose}
                              className={`group flex items-center gap-4 py-3 transition-colors ${active === i ? 'bg-hover' : 'hover:bg-hover'}`}
                            >
                              <Thumb episodeNumber={e.episodeNumber} thumbnailUrl={e.thumbnailUrl} videoId={e.primaryVideoId} alt="" sizes="112px" className="aspect-video w-28 shrink-0" />
                              <div className="min-w-0">
                                <p className="meta text-gold">Ep. {e.episodeNumber} · {formatDate(e.releaseDate)}</p>
                                <p className="mt-1 truncate font-display text-lg text-ivory">{e.title}</p>
                              </div>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                    {data.total > data.episodes.length && (
                      <Link href={`/episodes?q=${encodeURIComponent(trimmed)}`} onClick={onClose} className="group mt-5 inline-flex items-center gap-2 meta hover:text-gold">
                        See all {data.total.toLocaleString('en-IN')} results <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" strokeWidth={1.25} />
                      </Link>
                    )}
                  </section>
                  <aside className="space-y-10">
                    {data.storylines.length > 0 && (
                      <section>
                        <p className="eyebrow mb-4">Storylines</p>
                        <ul className="space-y-2">
                          {data.storylines.map((s) => {
                            idx++
                            const i = idx
                            return (
                              <li key={s.slug}>
                                <Link href={`/storyline/${s.slug}`} onClick={onClose} className={`block py-1 font-display text-lg italic hover:text-gold ${active === i ? 'text-gold' : 'text-ivory'}`}>
                                  {s.title} <span className="meta not-italic">· {s.episodeCount} ep</span>
                                </Link>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    )}
                    {data.characters.length > 0 && (
                      <section>
                        <p className="eyebrow mb-4">Characters</p>
                        <ul className="space-y-2">
                          {data.characters.map((c) => {
                            idx++
                            const i = idx
                            return (
                              <li key={c.slug}>
                                <Link href={`/character/${c.slug}`} onClick={onClose} className={`block py-1 font-display text-lg hover:text-gold ${active === i ? 'text-gold' : 'text-ivory'}`}>
                                  {c.name}
                                </Link>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    )}
                  </aside>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
