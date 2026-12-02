'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Check, History, Play, X } from 'lucide-react'
import { useHistory, useHydrated } from '@/hooks/use-local'
import { useEpisodeCards } from '@/hooks/use-episode-cards'
import { clearHistory, removeFromHistory } from '@/lib/storage/actions'
import { Thumb } from '@/components/ui/thumb'
import { ProgressBar } from '@/components/ui/progress-bar'
import { EmptyState } from '@/components/ui/empty-state'
import { formatDuration } from '@/utils/format'
import { Tabs } from './tabs'

type Tab = 'recent' | 'progress' | 'completed'

function when(ms: number) {
  const s = (Date.now() - ms) / 1000
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function HistoryView() {
  const [tab, setTab] = useState<Tab>('recent')
  const [confirm, setConfirm] = useState(false)
  const history = useHistory()
  const hydrated = useHydrated()
  const all = useMemo(() => Object.entries(history).map(([n, h]) => ({ n: Number(n), h })).sort((a, b) => b.h.t - a.h.t), [history])
  const inProgress = all.filter((x) => !x.h.c && x.h.p > 0)
  const completed = all.filter((x) => x.h.c)
  const rows = tab === 'recent' ? all : tab === 'progress' ? inProgress : completed
  const visible = rows.slice(0, 200)
  const { items } = useEpisodeCards(hydrated ? visible.map((r) => r.n) : [])
  const cards = new Map(items.map((c) => [c.episodeNumber, c]))

  if (!hydrated) return <div className="page"><div className="skeleton h-64 w-full" /></div>

  if (!all.length) {
    return (
      <div className="page">
        <EmptyState icon={<History className="size-8" strokeWidth={1} />} title="Nothing watched yet" body="Your viewing history, progress and completed episodes will appear here — stored privately in this browser." action={{ href: '/episodes', label: 'Start watching' }} />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <Tabs<Tab>
          label="Watch history filter"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'recent', label: 'Recently watched', count: all.length },
            { value: 'progress', label: 'In progress', count: inProgress.length },
            { value: 'completed', label: 'Completed', count: completed.length },
          ]}
        />
        {confirm ? (
          <span className="flex items-center gap-4 text-xs">
            <span className="text-stone">Erase all history and progress?</span>
            <button className="text-danger hover:underline" onClick={() => { clearHistory(); setConfirm(false) }}>Yes, clear</button>
            <button className="text-muted hover:text-ivory" onClick={() => setConfirm(false)}>Cancel</button>
          </span>
        ) : (
          <button className="meta hover:text-danger" onClick={() => setConfirm(true)}>Clear watch history</button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState title={tab === 'progress' ? 'Nothing in progress' : 'No completed episodes yet'} body="Episodes count as completed once you watch most of them." />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {visible.map(({ n, h }) => {
            const card = cards.get(n)
            const pct = h.c ? 1 : h.d ? h.p / h.d : 0
            return (
              <li key={n} className="group grid grid-cols-[7rem_1fr_auto] items-center gap-4 py-4 sm:grid-cols-[11rem_1fr_auto] sm:gap-6">
                <Link prefetch={false} href={`/watch/${n}`} className="relative block border border-line" aria-label={`${h.c ? 'Watch again' : 'Resume'} episode ${n}`}>
                  <Thumb episodeNumber={n} thumbnailUrl={card?.thumbnailUrl} videoId={card?.primaryVideoId} alt="" sizes="176px" className="aspect-video" />
                  <span className="absolute inset-0 z-10 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="size-6 text-ivory" fill="currentColor" strokeWidth={0} />
                  </span>
                  <ProgressBar value={pct} className="absolute inset-x-0 bottom-0 z-10" />
                </Link>
                <div className="min-w-0">
                  <p className="meta">
                    <span className="text-gold">Ep. {n}</span> · {when(h.t)}
                    {h.n > 1 && <> · watched {h.n}×</>}
                  </p>
                  <Link prefetch={false} href={`/episode/${n}`} className="mt-1 line-clamp-1 font-display text-lg text-ivory hover:text-gold">
                    {card?.title ?? h.ti ?? `Episode ${n}`}
                  </Link>
                  <p className="meta mt-1.5">
                    {h.c ? (
                      <span className="inline-flex items-center gap-1 text-gold"><Check className="size-3" strokeWidth={2} /> Completed</span>
                    ) : (
                      <>{formatDuration(h.p)} of {formatDuration(h.d)} · {Math.round(pct * 100)}%</>
                    )}
                  </p>
                </div>
                <button onClick={() => removeFromHistory(n)} className="btn-icon border-transparent" aria-label={`Remove episode ${n} from history`} title="Remove from history">
                  <X className="size-4" strokeWidth={1.25} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > visible.length && <p className="meta mt-6">Showing the 200 most recent of {rows.length}.</p>}
    </div>
  )
}
