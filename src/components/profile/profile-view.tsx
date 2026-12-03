'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Download, FileJson, Trophy } from 'lucide-react'
import { useActivity, useFavorites, useHistory, useHydrated, usePrefs, useProfile, useWatchlist } from '@/hooks/use-local'
import { updateProfile, localDay } from '@/lib/storage/actions'
import { computeStats } from '@/lib/storage/stats'
import { displayNameSchema } from '@/lib/validation/schemas'
import { AVATARS, DEFAULT_AVATAR, getAvatar } from '@/utils/fan'
import { formatWatchTime } from '@/utils/format'
import { Avatar } from '@/components/ui/avatar'
import { ProgressBar } from '@/components/ui/progress-bar'
import { siteConfig } from '@/config/site'
import { downloadCertificate, renderCertificate, type CertificateData } from './certificate'

const schema = z.object({ displayName: displayNameSchema, avatar: z.string() })
type Values = z.infer<typeof schema>

export function ProfileView({ totalEpisodes, storylineTitles }: { totalEpisodes: number; storylineTitles: Record<string, string> }) {
  const hydrated = useHydrated()
  const profile = useProfile()
  const history = useHistory()
  const activity = useActivity()
  const watchlist = useWatchlist()
  const favorites = useFavorites()
  const prefs = usePrefs()
  const stats = useMemo(() => computeStats(history, activity, totalEpisodes, localDay()), [history, activity, totalEpisodes])
  const [saved, setSaved] = useState(false)
  const [lbState, setLbState] = useState<'idle' | 'saving' | 'error' | 'disabled'>('idle')
  const [downloading, setDownloading] = useState(false)
  const previewRef = useRef<HTMLCanvasElement>(null)

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { displayName: '', avatar: DEFAULT_AVATAR } })
  const avatar = useWatch({ control: form.control, name: 'avatar' })
  const nameDraft = useWatch({ control: form.control, name: 'displayName' })
  useEffect(() => {
    if (profile) form.reset({ displayName: profile.displayName, avatar: getAvatar(profile.avatar).id })
  }, [profile?.visitorId]) // eslint-disable-line react-hooks/exhaustive-deps

  const cert: CertificateData = {
    displayName: nameDraft || profile?.displayName || '',
    avatar: avatar || getAvatar(profile?.avatar).id,
    episodesWatched: stats.episodesWatched,
    completed: stats.completed,
    totalWatchSeconds: stats.totalWatchSeconds,
    streak: stats.currentStreak,
    levelTitle: stats.level.level.title,
  }
  const certKey = JSON.stringify(cert)
  useEffect(() => {
    if (hydrated && previewRef.current) renderCertificate(previewRef.current, JSON.parse(certKey))
  }, [certKey, hydrated])

  async function syncLeaderboard(values: { displayName: string; avatar: string }, optIn: boolean) {
    if (!profile || !optIn || !siteConfig.leaderboardEnabled) return
    setLbState('saving')
    try {
      const r = await fetch('/api/leaderboard/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId: profile.visitorId, ...values }),
      })
      setLbState(r.ok ? 'idle' : r.status === 503 ? 'disabled' : 'error')
    } catch {
      setLbState('error')
    }
  }

  async function onSubmit(values: Values) {
    updateProfile(values)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
    await syncLeaderboard(values, profile?.leaderboardOptIn ?? false)
  }

  function exportData() {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), profile: { displayName: profile?.displayName, avatar: profile?.avatar }, history, watchlist, favorites, activity, prefs }, null, 2)],
      { type: 'application/json' },
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'gokuldham-noir-my-data.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  if (!hydrated || !profile) return <div className="page"><div className="skeleton h-96 w-full" /></div>

  const statTiles: [string, string, string?][] = [
    ['Episodes watched', stats.episodesWatched.toLocaleString('en-IN')],
    ['Completed', stats.completed.toLocaleString('en-IN'), `${stats.completionPct.toFixed(stats.completionPct < 10 ? 1 : 0)}% of the collection`],
    ['Total watch time', formatWatchTime(stats.totalWatchSeconds)],
    ['Watching streak', `${stats.currentStreak} day${stats.currentStreak === 1 ? '' : 's'}`, `Longest · ${stats.longestStreak}`],
    ['In progress', String(stats.inProgress)],
    ['Favourite storyline', stats.favoriteStoryline ? (storylineTitles[stats.favoriteStoryline] ?? '—') : '—'],
  ]

  return (
    <div className="page grid gap-16 xl:grid-cols-[1fr_24rem]">
      <div className="space-y-16">
        {/* Identity */}
        <section aria-labelledby="identity" className="grid gap-8 border border-line p-6 sm:grid-cols-[auto_1fr] sm:p-10">
          <Avatar id={avatar} size={112} priority />
          <div>
            <p className="eyebrow">{stats.level.level.title}</p>
            <h2 id="identity" className="mt-3 font-display text-4xl text-ivory">{nameDraft || profile.displayName || <span className="italic text-muted">Anonymous fan</span>}</h2>
            <div className="mt-6 max-w-md">
              <ProgressBar value={stats.level.progress} />
              <p className="meta mt-2">
                {stats.level.next ? `${stats.level.next.min - stats.completed} completed episodes to ${stats.level.next.title}` : 'Highest level reached'}
              </p>
            </div>
          </div>
        </section>

        {/* Stats */}
        <section aria-labelledby="stats">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="stats" className="font-display text-3xl text-ivory">Your statistics</h2>
            <p className="meta">Local · tracked in this browser only</p>
          </div>
          <dl className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-3">
            {statTiles.map(([k, v, sub]) => (
              <div key={k} className="bg-noir p-5 sm:p-7">
                <dt className="meta">{k}</dt>
                <dd className="mt-3 font-display text-3xl leading-tight text-ivory sm:text-4xl">{v}</dd>
                {sub && <dd className="meta mt-2 text-muted">{sub}</dd>}
              </div>
            ))}
          </dl>
        </section>

        {/* Edit identity */}
        <section aria-labelledby="edit">
          <h2 id="edit" className="mb-6 font-display text-3xl text-ivory">Anonymous identity</h2>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8" noValidate>
            <div className="max-w-md">
              <label htmlFor="displayName" className="eyebrow mb-3 block">Display name</label>
              <input id="displayName" {...form.register('displayName')} className="field" maxLength={32} placeholder="e.g. Garba Lover 2008" />
              {form.formState.errors.displayName && <p className="mt-2 text-xs text-danger">{form.formState.errors.displayName.message}</p>}
            </div>
            <fieldset>
              <legend className="eyebrow mb-4">Choose your avatar</legend>
              <div className="grid max-h-[28rem] grid-cols-3 gap-3 overflow-y-auto pr-1 sm:grid-cols-4 lg:grid-cols-6">
                {AVATARS.map((a) => (
                  <label key={a.id} className={`flex cursor-pointer flex-col items-center gap-3 border p-4 text-center transition-colors ${avatar === a.id ? 'border-gold bg-hover' : 'border-line hover:border-gold/50'}`}>
                    <input type="radio" value={a.id} {...form.register('avatar')} className="sr-only" />
                    <Avatar id={a.id} size={52} />
                    <span className="text-[0.65rem] leading-tight text-stone">{a.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex max-w-xl cursor-pointer items-start gap-3 text-sm text-stone">
              <input
                type="checkbox"
                className="mt-1 accent-[#CBB68B]"
                checked={profile.leaderboardOptIn}
                onChange={(e) => {
                  updateProfile({ leaderboardOptIn: e.target.checked })
                  if (e.target.checked) syncLeaderboard(form.getValues(), true)
                }}
                disabled={!siteConfig.leaderboardEnabled}
              />
              <span>
                Show my display name on the <Link href="/leaderboard" className="text-gold hover:underline">global leaderboard</Link>. Rankings only use watch time the server observed — never numbers from this browser.
              </span>
            </label>
            <div className="flex items-center gap-4">
              <button type="submit" className="btn btn-gold">Save identity</button>
              {saved && <span className="meta text-gold" role="status">Saved</span>}
              {lbState === 'error' && <span className="text-xs text-danger">Leaderboard update failed</span>}
              {lbState === 'disabled' && <span className="text-xs text-stone">Global leaderboard isn’t enabled on this deployment</span>}
            </div>
          </form>
        </section>

        <section aria-labelledby="data" className="border-t border-line pt-10">
          <h2 id="data" className="eyebrow mb-4">Your data</h2>
          <p className="max-w-xl text-sm leading-relaxed text-stone">
            History, watchlist, favourites and statistics are stored only in this browser’s LocalStorage. Clearing site data removes them. Export a copy for safekeeping.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={exportData} className="btn btn-outline"><FileJson className="size-4" strokeWidth={1.25} /> Export my data</button>
            <Link href="/leaderboard" className="btn btn-outline"><Trophy className="size-4" strokeWidth={1.25} /> Leaderboard</Link>
          </div>
        </section>
      </div>

      {/* Certificate */}
      <aside aria-labelledby="cert" className="xl:sticky xl:top-28 xl:self-start">
        <p className="eyebrow mb-3">Shareable</p>
        <h2 id="cert" className="mb-6 font-display text-3xl text-ivory">Fan certificate</h2>
        <canvas ref={previewRef} className="aspect-[9/16] w-full max-w-sm border border-line" aria-label="Fan certificate preview" role="img" />
        <button
          type="button"
          className="btn btn-gold mt-6 w-full max-w-sm"
          disabled={downloading}
          onClick={async () => {
            setDownloading(true)
            try {
              await downloadCertificate(cert)
            } finally {
              setDownloading(false)
            }
          }}
        >
          <Download className="size-4" strokeWidth={1.25} /> {downloading ? 'Preparing…' : 'Download PNG · 1080 × 1920'}
        </button>
      </aside>
    </div>
  )
}