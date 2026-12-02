'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Smartphone } from 'lucide-react'
import type { LeaderboardEntry } from '@/types'
import { useActivity, useHistory, useHydrated, useProfile } from '@/hooks/use-local'
import { computeStats } from '@/lib/storage/stats'
import { localDay } from '@/lib/storage/actions'
import { Monogram } from '@/components/ui/monogram'
import { EmptyState } from '@/components/ui/empty-state'
import { formatWatchTime } from '@/utils/format'

type State = { status: 'loading' } | { status: 'ready'; entries: LeaderboardEntry[]; me: LeaderboardEntry | null } | { status: 'disabled' } | { status: 'error' }

export function LeaderboardView({ totalEpisodes }: { totalEpisodes: number }) {
  const profile = useProfile()
  const history = useHistory()
  const activity = useActivity()
  const hydrated = useHydrated()
  const [state, setState] = useState<State>({ status: 'loading' })
  const local = useMemo(() => computeStats(history, activity, totalEpisodes, localDay()), [history, activity, totalEpisodes])

  useEffect(() => {
    if (!profile) return
    fetch(`/api/leaderboard?visitorId=${encodeURIComponent(profile.visitorId)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setState(d.disabled ? { status: 'disabled' } : { status: 'ready', entries: d.entries ?? [], me: d.me ?? null }))
      .catch(() => setState({ status: 'error' }))
  }, [profile])

  const localCard = (
    <section className="border border-line p-6 sm:p-8" aria-labelledby="local-stats">
      <p className="eyebrow mb-3 flex items-center gap-2"><Smartphone className="size-3.5" strokeWidth={1.25} /> Local statistics · not verified</p>
      <div className="flex items-center gap-5">
        <Monogram id={profile?.avatar} size={56} />
        <div>
          <h2 id="local-stats" className="font-display text-2xl text-ivory">{profile?.displayName || 'You'}</h2>
          <p className="meta mt-1">{local.level.level.title}</p>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-px border border-line bg-line">
        {[
          ['Completed', local.completed.toLocaleString('en-IN')],
          ['Watch time', formatWatchTime(local.totalWatchSeconds)],
          ['Streak', `${local.currentStreak}d`],
        ].map(([k, v]) => (
          <div key={k} className="bg-noir p-4">
            <dt className="meta">{k}</dt>
            <dd className="mt-2 font-display text-2xl text-ivory">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs leading-relaxed text-muted">These numbers live in this browser and can’t be checked by the server, so they are never used for global rankings.</p>
    </section>
  )

  if (!hydrated || state.status === 'loading') return <div className="page"><div className="skeleton h-96 w-full" /></div>

  if (state.status === 'disabled' || state.status === 'error') {
    return (
      <div className="page grid gap-10 lg:grid-cols-[1fr_24rem]">
        <EmptyState
          title={state.status === 'disabled' ? 'Local-only leaderboard' : 'Leaderboard unavailable'}
          body={
            state.status === 'disabled'
              ? 'The global leaderboard needs a database to verify watch time on the server. Rather than show unverifiable rankings, this deployment shows only your own local statistics.'
              : 'The global leaderboard could not be reached. Your local statistics are shown instead.'
          }
          action={{ href: '/profile', label: 'Open fan profile' }}
        />
        {localCard}
      </div>
    )
  }

  const { entries, me } = state
  return (
    <div className="page grid gap-12 lg:grid-cols-[1fr_24rem]">
      <section aria-labelledby="global">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 id="global" className="font-display text-3xl text-ivory">Top 50 fans</h2>
          <p className="meta flex items-center gap-1.5 text-gold"><ShieldCheck className="size-3.5" strokeWidth={1.25} /> Server-verified watch time</p>
        </div>
        {entries.length === 0 ? (
          <EmptyState title="The board is empty" body="Watch episodes and opt in from your fan profile to claim the first seat." action={{ href: '/profile', label: 'Join the leaderboard' }} />
        ) : (
          <div className="overflow-x-auto border border-line">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  {['Rank', 'Fan', 'Completed', 'Watch time', 'Streak', 'Level'].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-sans text-[0.62rem] font-medium uppercase tracking-(--tracking-tight-label) text-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {entries.map((e) => (
                  <tr key={e.rank} className={e.isMe ? 'bg-hover' : 'hover:bg-noir-2'}>
                    <td className={`px-4 py-4 font-display text-2xl ${e.rank <= 3 ? 'italic text-gold' : 'text-stone'}`}>{e.rank}</td>
                    <td className="px-4 py-4">
                      <span className="flex items-center gap-3">
                        <Monogram id={e.avatar} size={34} />
                        <span className="text-ivory">{e.displayName}</span>
                        {e.isMe && <span className="meta text-gold">You</span>}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-ivory">{e.validatedWatchCount.toLocaleString('en-IN')}</td>
                    <td className="px-4 py-4 text-stone">{formatWatchTime(e.totalWatchTime)}</td>
                    <td className="px-4 py-4 text-stone">{e.currentStreak}d</td>
                    <td className="px-4 py-4 font-display italic text-stone">{e.fanLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <aside className="space-y-8">
        <section className="border border-gold/40 p-6 sm:p-8">
          <p className="eyebrow mb-3 flex items-center gap-2"><ShieldCheck className="size-3.5" strokeWidth={1.25} /> Your verified standing</p>
          {me ? (
            <>
              <p className="font-display text-5xl italic text-gold">#{me.rank}</p>
              <p className="mt-3 text-sm text-stone">{me.validatedWatchCount} verified completions · {formatWatchTime(me.totalWatchTime)}</p>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-stone">
              No verified viewing yet. Play episodes here and opt in from your <Link href="/profile" className="text-gold hover:underline">fan profile</Link>.
            </p>
          )}
        </section>
        {localCard}
      </aside>
    </div>
  )
}
