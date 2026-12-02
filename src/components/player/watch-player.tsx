'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink, Gauge, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react'
import type { EpisodeCard } from '@/types'
import { loadYouTubeIframeApi, YT_ERRORS } from './youtube-api'
import { ensureProfile, registerPlay, saveProgress, setPrefs } from '@/lib/storage/actions'
import { read } from '@/lib/storage/store'
import type { HistoryMap } from '@/lib/storage/schemas'
import { usePrefs, useHydrated } from '@/hooks/use-local'
import { siteConfig } from '@/config/site'
import { formatDuration } from '@/utils/format'

interface Props {
  episodeNumber: number
  title: string
  duration: number
  storylineId: string | null
  videoIds: string[]
  prev: EpisodeCard | null
  next: EpisodeCard | null
  /** Query string preserved on prev/next links (e.g. ?storyline=slug). */
  navQuery: string
}

type Status = 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'unavailable' | 'no-video'

const SAVE_EVERY_MS = 5_000
const HEARTBEAT_EVERY_MS = 30_000
const AUTOPLAY_SECONDS = 8

export function WatchPlayer({ episodeNumber, title, duration, storylineId, videoIds, prev, next, navQuery }: Props) {
  const router = useRouter()
  const prefs = usePrefs()
  const hydrated = useHydrated()
  const hostRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YT.Player | null>(null)
  const [candidate, setCandidate] = useState(0)
  const [status, setStatus] = useState<Status>(videoIds.length ? 'loading' : 'no-video')
  const [errors, setErrors] = useState<string[]>([])
  const [rates, setRates] = useState<number[]>([1])
  const [rate, setRate] = useState(1)
  const [resumedFrom, setResumedFrom] = useState(0)
  const [countdown, setCountdown] = useState<number | null>(null)

  const ref = useRef({ episodeNumber, duration, storylineId, title })
  useEffect(() => {
    ref.current = { episodeNumber, duration, storylineId, title }
  }, [episodeNumber, duration, storylineId, title])
  const lastTick = useRef<number | null>(null)
  const registered = useRef(false)
  const heartbeatDisabled = useRef(!siteConfig.leaderboardEnabled)
  const lastBeat = useRef(0)

  const videoId = videoIds[candidate]

  /** Persist position + real watched seconds since last tick. */
  const persist = useCallback((playing: boolean) => {
    const p = playerRef.current
    if (!p || typeof p.getCurrentTime !== 'function') return
    const now = Date.now()
    const delta = playing && lastTick.current ? (now - lastTick.current) / 1000 : 0
    lastTick.current = playing ? now : null
    const pos = p.getCurrentTime() || 0
    const dur = p.getDuration() || ref.current.duration
    if (pos > 0) saveProgress(ref.current, pos, dur, delta)
  }, [])

  const heartbeat = useCallback(async () => {
    if (heartbeatDisabled.current || !videoId) return
    if (Date.now() - lastBeat.current < HEARTBEAT_EVERY_MS - 1000) return
    lastBeat.current = Date.now()
    try {
      const r = await fetch('/api/watch/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          visitorId: ensureProfile().visitorId,
          episodeNumber: ref.current.episodeNumber,
          videoId,
          position: Math.floor(playerRef.current?.getCurrentTime?.() ?? 0),
        }),
      })
      if (r.status === 202 || r.status === 503) heartbeatDisabled.current = true
    } catch {
      /* offline — local history still works */
    }
  }, [videoId])

  // Create / recreate the player whenever the candidate video changes.
  useEffect(() => {
    if (!videoId || !hostRef.current) return
    let cancelled = false
    const host = hostRef.current
    const mount = document.createElement('div')
    host.appendChild(mount)

    const h = read<HistoryMap>('history')[episodeNumber]
    const start = h && !h.c && h.p > 10 && (!h.d || h.p < h.d - 30) ? Math.floor(h.p) : 0

    loadYouTubeIframeApi()
      .then((YTApi) => {
        if (cancelled) return
        playerRef.current = new YTApi.Player(mount, {
          videoId,
          width: '100%',
          height: '100%',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            start,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return
              setStatus('ready')
              setResumedFrom(start)
              const available = e.target.getAvailablePlaybackRates?.() ?? [1]
              setRates(available.length ? available : [1])
              const preferred = read<{ playbackRate: number }>('prefs').playbackRate
              if (available.includes(preferred) && preferred !== 1) {
                e.target.setPlaybackRate(preferred)
                setRate(preferred)
              }
            },
            onStateChange: (e) => {
              if (cancelled) return
              const S = window.YT.PlayerState
              if (e.data === S.PLAYING) {
                setStatus('playing')
                lastTick.current = Date.now()
                if (!registered.current) {
                  registered.current = true
                  registerPlay(ref.current)
                }
                heartbeat()
              } else if (e.data === S.PAUSED || e.data === S.BUFFERING) {
                persist(e.data !== S.PAUSED)
                if (e.data === S.PAUSED) setStatus('paused')
              } else if (e.data === S.ENDED) {
                persist(true)
                const dur = e.target.getDuration() || ref.current.duration
                saveProgress(ref.current, dur, dur, 0)
                setStatus('ended')
              }
            },
            onPlaybackRateChange: (e) => setRate(e.data),
            onError: (e) => {
              if (cancelled) return
              const msg = YT_ERRORS[e.data as number] ?? `Playback error ${e.data}`
              setErrors((prevErrs) => [...prevErrs, `${videoId}: ${msg}`])
              // Smart playback: fall back to the next configured alternative video ID.
              if (candidate + 1 < videoIds.length) {
                setStatus('loading')
                setCandidate((c) => c + 1)
              } else setStatus('unavailable')
            },
          },
        })
      })
      .catch(() => !cancelled && setStatus('unavailable'))

    return () => {
      cancelled = true
      try {
        persist(false)
        playerRef.current?.destroy()
      } catch {
        /* player already gone */
      }
      playerRef.current = null
      host.innerHTML = ''
    }
  }, [videoId, candidate, videoIds.length, episodeNumber, persist, heartbeat])

  // Periodic progress save + heartbeat while playing.
  useEffect(() => {
    if (status !== 'playing') return
    const save = setInterval(() => persist(true), SAVE_EVERY_MS)
    const beat = setInterval(heartbeat, HEARTBEAT_EVERY_MS)
    return () => {
      clearInterval(save)
      clearInterval(beat)
    }
  }, [status, persist, heartbeat])

  // Save when the tab is hidden or the page is unloading.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && persist(status === 'playing')
    window.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
    }
  }, [persist, status])

  // Autoplay-next countdown.
  const nextHref = next ? `/watch/${next.episodeNumber}${navQuery}` : null
  useEffect(() => {
    if (status !== 'ended' || !nextHref || !prefs.autoplayNext) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start countdown when playback ends
    setCountdown(AUTOPLAY_SECONDS)
    const t = setInterval(() => setCountdown((c) => (c === null ? null : c - 1)), 1000)
    return () => clearInterval(t)
  }, [status, nextHref, prefs.autoplayNext])
  useEffect(() => {
    if (countdown === 0 && nextHref) router.push(nextHref)
  }, [countdown, nextHref, router])

  const changeRate = (r: number) => {
    playerRef.current?.setPlaybackRate(r)
    setRate(r)
    setPrefs({ playbackRate: r })
  }

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden border border-line bg-black">
        <div ref={hostRef} className="absolute inset-0 [&>div]:h-full [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:h-full [&>iframe]:w-full" />
        {status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center" role="status">
            <span className="meta animate-pulse">Threading the reel…</span>
          </div>
        )}
        {(status === 'unavailable' || status === 'no-video') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-noir-2 px-6 text-center">
            <p className="eyebrow">{status === 'no-video' ? 'Not yet linked' : 'Unavailable here'}</p>
            <p className="max-w-md font-display text-2xl italic text-ivory">
              {status === 'no-video' ? 'This episode has no video linked yet.' : 'This episode can’t be played in the embedded player.'}
            </p>
            {status === 'unavailable' && (
              <>
                <p className="max-w-md text-sm text-stone">
                  The uploader may restrict embedding, or it may be unavailable in your region. We tried {videoIds.length} official source
                  {videoIds.length === 1 ? '' : 's'}.
                </p>
                <a href={`https://www.youtube.com/watch?v=${videoIds[0]}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline">
                  <ExternalLink className="size-4" strokeWidth={1.25} /> Open on YouTube
                </a>
              </>
            )}
          </div>
        )}
        <AnimatePresence>
          {countdown !== null && countdown > 0 && next && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-10 flex items-center justify-center bg-noir/85 backdrop-blur-sm">
              <div className="text-center">
                <p className="eyebrow">Up next in {countdown}s</p>
                <p className="mt-3 font-display text-3xl text-ivory">
                  <span className="italic text-gold">Ep. {next.episodeNumber}</span> — {next.title}
                </p>
                <div className="mt-8 flex justify-center gap-3">
                  <Link href={nextHref!} className="btn btn-gold">Play now</Link>
                  <button className="btn btn-outline" onClick={() => setCountdown(null)}>
                    <X className="size-4" strokeWidth={1.25} /> Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Controls bar (play/pause/volume/fullscreen are YouTube's own controls) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-x border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          {prev ? (
            <Link href={`/watch/${prev.episodeNumber}${navQuery}`} className="btn-icon" aria-label={`Previous episode ${prev.episodeNumber}`} title={`Previous · Ep. ${prev.episodeNumber}`}>
              <SkipBack className="size-4" strokeWidth={1.25} />
            </Link>
          ) : (
            <span className="btn-icon opacity-30" aria-hidden><SkipBack className="size-4" strokeWidth={1.25} /></span>
          )}
          {next ? (
            <Link href={nextHref!} className="btn-icon" aria-label={`Next episode ${next.episodeNumber}`} title={`Next · Ep. ${next.episodeNumber}`}>
              <SkipForward className="size-4" strokeWidth={1.25} />
            </Link>
          ) : (
            <span className="btn-icon opacity-30" aria-hidden><SkipForward className="size-4" strokeWidth={1.25} /></span>
          )}
          {resumedFrom > 0 && (
            <button
              type="button"
              className="btn btn-ghost px-3"
              onClick={() => {
                playerRef.current?.seekTo(0, true)
                setResumedFrom(0)
              }}
              title="Start from the beginning"
            >
              <RotateCcw className="size-3.5" strokeWidth={1.25} /> Resumed at {formatDuration(resumedFrom)} · Start over
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {rates.length > 1 && (
            <label className="flex items-center gap-2 meta">
              <Gauge className="size-4 text-gold" strokeWidth={1.25} />
              <span className="sr-only">Playback speed</span>
              <select value={rate} onChange={(e) => changeRate(Number(e.target.value))} className="border border-line bg-noir-2 px-2 py-1.5 text-xs text-ivory focus:border-gold focus:outline-none">
                {rates.map((r) => (
                  <option key={r} value={r}>
                    {r}×
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex cursor-pointer items-center gap-2.5 meta">
            <input
              type="checkbox"
              checked={hydrated ? prefs.autoplayNext : true}
              onChange={(e) => setPrefs({ autoplayNext: e.target.checked })}
              className="peer sr-only"
            />
            <span className="relative h-4 w-7 rounded-full border border-line-strong transition-colors peer-checked:border-gold peer-checked:bg-gold/20 peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-gold after:absolute after:left-0.5 after:top-1/2 after:size-2.5 after:-translate-y-1/2 after:rounded-full after:bg-stone after:transition-transform peer-checked:after:translate-x-3 peer-checked:after:bg-gold" />
            Autoplay next
          </label>
          {videoIds.length > 1 && (
            <span className="meta text-muted" title={errors.join('\n')}>
              Source {candidate + 1}/{videoIds.length}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
