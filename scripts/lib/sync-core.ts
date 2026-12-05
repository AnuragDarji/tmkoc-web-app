/**
 * Quota-efficient YouTube → JSON synchronisation engine.
 *
 *  channels.list (1u, cached forever in state) → uploads playlist
 *  playlistItems.list (1u / 50 videos, newest first, stops at already-known videos)
 *  videos.list (1u / 50 NEW or CHANGED videos only)
 *
 * search.list (100u) is never used. Pure w.r.t. I/O: storage and HTTP are injected.
 */
import fs from 'node:fs'
import path from 'node:path'
import type { Character, Episode, Storyline } from '../../src/types'
import { YouTubeClient, YouTubeApiError, type Transport } from '../../src/lib/youtube/client'
import { QuotaExceededError, QuotaTracker, type QuotaLedger } from '../../src/lib/youtube/quota'
import { displayTitle, normalizeVideo, prefilterTitle, type NormalizedVideo, type NormalizeOptions } from '../../src/lib/youtube/normalize'
import { autoLinkCharacters } from './dataset'

export interface SyncState {
  version: 1
  channels: Record<string, { uploadsPlaylistId: string; lastFullSyncAt?: string | null }>
  /** Extra playlists (YOUTUBE_PLAYLIST_IDS), e.g. official "Full Episodes" playlists. */
  playlists?: Record<string, { lastFullSyncAt?: string | null }>
  /**
   * Where an unfinished deep walk stopped, keyed by playlist ID (uploads or extra playlist).
   * The next run continues from here instead of starting over, so the page cap
   * can never block older episodes forever.
   */
  resume?: Record<string, string>
  lastSuccessAt: string | null
  lastAttemptAt: string | null
  lastError: { at: string; kind: string; message: string } | null
  quota?: QuotaLedger
  quotaHistory: { date: string; used: number; requests: number }[]
  runs: SyncRunSummary[]
}

export interface SyncRunSummary {
  at: string
  mode: string
  status: 'success' | 'partial' | 'failed' | 'skipped'
  added: number
  updated: number
  unchanged: number
  duplicatesSkipped: number
  unmatched: number
  unitsUsed: number
  message?: string
}

export interface SyncStore {
  readEpisodes(): Episode[]
  writeEpisodes(list: Episode[]): void
  readStorylines(): Storyline[]
  writeStorylines(list: Storyline[]): void
  readCharacters(): Character[]
  readState(): SyncState
  writeState(state: SyncState): void
  writeReport(report: unknown): string
}

export const emptyState = (): SyncState => ({
  version: 1,
  channels: {},
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  quotaHistory: [],
  runs: [],
})

export function fileStore(dataDir: string): SyncStore {
  const f = (n: string) => path.join(dataDir, n)
  const read = <T,>(n: string, fb: T): T => {
    try {
      return JSON.parse(fs.readFileSync(f(n), 'utf8')) as T
    } catch {
      return fb
    }
  }
  const write = (n: string, d: unknown) => {
    fs.mkdirSync(path.dirname(f(n)), { recursive: true })
    const tmp = `${f(n)}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2) + '\n')
    fs.renameSync(tmp, f(n))
  }
  return {
    readEpisodes: () => read<Episode[]>('episodes.json', []),
    writeEpisodes: (l) => write('episodes.json', [...l].sort((a, b) => a.episodeNumber - b.episodeNumber)),
    readStorylines: () => read<Storyline[]>('storylines.json', []),
    writeStorylines: (l) => write('storylines.json', l),
    readCharacters: () => read<Character[]>('characters.json', []),
    readState: () => ({ ...emptyState(), ...read<Partial<SyncState>>('youtube-sync.json', {}) }) as SyncState,
    writeState: (s) => write('youtube-sync.json', s),
    writeReport: (r) => {
      const name = `sync-reports/sync-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
      write(name, r)
      return f(name)
    },
  }
}

export interface SyncOptions {
  apiKey: string
  channelIds: string[]
  /** Curated playlists walked in full every run. Their titles skip the show-name filter. */
  playlistIds?: string[]
  normalize: NormalizeOptions
  quotaBudget: number
  maxPagesPerRun: number
  intervalHours: number
  refreshDays: number
  mode: 'auto' | 'full' | 'refresh-stale'
  force?: boolean
  dryRun?: boolean
  transport?: Transport
  cacheDir?: string
  cacheTtlMinutes?: number
  baseDelayMs?: number
  now?: () => Date
  log?: (msg: string) => void
}

export interface SyncReport {
  startedAt: string
  finishedAt: string
  mode: string
  status: SyncRunSummary['status']
  message: string
  channels: {
    channelId: string
    source?: 'channel' | 'playlist'
    playlistId?: string
    pagesRead: number
    itemsSeen: number
    stoppedAtKnown: boolean
    truncated: boolean
    resumedFromSavedPosition?: boolean
    completedFullWalk?: boolean
  }[]
  added: number[]
  updated: number[]
  unchanged: number[]
  duplicatesSkipped: string[]
  alternativesAdded: { episodeNumber: number; videoId: string }[]
  primarySwaps: { episodeNumber: number; from: string; to: string }[]
  unmatched: { videoId: string; title: string; reason: string }[]
  removedUnavailable: { episodeNumber: number; videoId: string }[]
  unpublished: number[]
  demoRecordsRemoved: number
  characterLinks: number
  quota: { usedThisRun: number; usedToday: number; budget: number; remaining: number; byOperation: QuotaLedger['byOperation'] }
  network: { requests: number; cacheHits: number; retries: number }
  /** Episode numbers whose records changed (for DB synchronisation). */
  changedEpisodeNumbers: number[]
}

const HOUR = 3_600_000

export async function runSync(store: SyncStore, opts: SyncOptions): Promise<SyncReport> {
  const now = opts.now ?? (() => new Date())
  const log = opts.log ?? (() => {})
  const startedAt = now().toISOString()
  const state = store.readState()
  const quota = new QuotaTracker(state.quota, opts.quotaBudget, now)
  const unitsAtStart = quota.ledger.used

  const report: SyncReport = {
    startedAt,
    finishedAt: startedAt,
    mode: opts.mode,
    status: 'success',
    message: '',
    channels: [],
    added: [],
    updated: [],
    unchanged: [],
    duplicatesSkipped: [],
    alternativesAdded: [],
    primarySwaps: [],
    unmatched: [],
    removedUnavailable: [],
    unpublished: [],
    demoRecordsRemoved: 0,
    characterLinks: 0,
    quota: { usedThisRun: 0, usedToday: 0, budget: opts.quotaBudget, remaining: 0, byOperation: {} },
    network: { requests: 0, cacheHits: 0, retries: 0 },
    changedEpisodeNumbers: [],
  }

  const finish = (status: SyncRunSummary['status'], message: string, persist = true) => {
    report.status = status
    report.message = message
    report.finishedAt = now().toISOString()
    report.quota = {
      usedThisRun: quota.ledger.used - unitsAtStart,
      usedToday: quota.ledger.used,
      budget: opts.quotaBudget,
      remaining: quota.remaining,
      byOperation: quota.ledger.byOperation,
    }
    if (persist && !opts.dryRun) {
      state.quota = quota.ledger
      const hist = state.quotaHistory.filter((h) => h.date !== quota.ledger.date)
      state.quotaHistory = [...hist, { date: quota.ledger.date, used: quota.ledger.used, requests: quota.ledger.requests }].slice(-30)
      state.runs = [
        ...state.runs,
        {
          at: startedAt,
          mode: opts.mode,
          status,
          added: report.added.length,
          updated: report.updated.length,
          unchanged: report.unchanged.length,
          duplicatesSkipped: report.duplicatesSkipped.length,
          unmatched: report.unmatched.length,
          unitsUsed: report.quota.usedThisRun,
          message,
        },
      ].slice(-30)
      store.writeState(state)
      store.writeReport(report)
    }
    return report
  }

  // ── Schedule & quota gates (no API calls made yet) ───────────────────
  if (!opts.force && state.lastSuccessAt && opts.mode === 'auto') {
    const ageH = (now().getTime() - new Date(state.lastSuccessAt).getTime()) / HOUR
    if (ageH < opts.intervalHours) {
      return finish('skipped', `Last successful sync ${ageH.toFixed(1)}h ago (< ${opts.intervalHours}h interval). Use --force to override.`, false)
    }
  }
  if (quota.isExhausted) {
    return finish('skipped', 'Quota was exhausted earlier today (Pacific time). Next attempt after the daily reset.', false)
  }
  if (!opts.channelIds.length && !opts.playlistIds?.length) throw new Error('No YOUTUBE_CHANNEL_IDS or YOUTUBE_PLAYLIST_IDS configured.')

  state.lastAttemptAt = startedAt
  const client = new YouTubeClient({
    apiKey: opts.apiKey,
    quota,
    transport: opts.transport,
    cacheDir: opts.cacheDir,
    cacheTtlMinutes: opts.cacheTtlMinutes,
    baseDelayMs: opts.baseDelayMs,
    log,
  })

  let episodes = store.readEpisodes()
  let storylines = store.readStorylines()
  const changed = new Set<number>()
  const byNumber = () => new Map(episodes.map((e) => [e.episodeNumber, e]))
  const videoIndex = () => {
    const m = new Map<string, number>()
    for (const e of episodes) {
      if (e.primaryVideoId) m.set(e.primaryVideoId, e.episodeNumber)
      for (const a of e.alternativeVideoIds) m.set(a, e.episodeNumber)
    }
    return m
  }

  try {
    if (opts.mode === 'refresh-stale') {
      await refreshStale()
    } else {
      await discover()
    }
  } catch (err) {
    const partial = changed.size > 0
    if (partial) persistDataset()
    const kind = err instanceof QuotaExceededError ? 'quota' : err instanceof YouTubeApiError ? 'api' : 'error'
    state.lastError = { at: now().toISOString(), kind, message: (err as Error).message }
    report.network = { ...client.stats, requests: client.stats.network }
    report.changedEpisodeNumbers = [...changed].sort((a, b) => a - b)
    log(`✗ ${(err as Error).message}`)
    return finish(partial ? 'partial' : 'failed', (err as Error).message)
  }

  persistDataset()
  state.lastError = null
  if (opts.mode !== 'refresh-stale') state.lastSuccessAt = startedAt
  report.network = { ...client.stats, requests: client.stats.network }
  report.changedEpisodeNumbers = [...changed].sort((a, b) => a - b)
  return finish('success', `Added ${report.added.length}, updated ${report.updated.length}, unchanged ${report.unchanged.length}.`)

  // ─────────────────────────────────────────────────────────────────────
  function persistDataset() {
    report.characterLinks = autoLinkCharacters(
      episodes.filter((e) => changed.has(e.episodeNumber)),
      store.readCharacters(),
    )
    if (!opts.dryRun) {
      store.writeEpisodes(episodes)
      store.writeStorylines(storylines)
    }
  }

  async function discover() {
    const known = videoIndex()
    const map = byNumber()
    const toFetch = new Set<string>()
    /** Videos found through a curated playlist: the show-name filter is skipped for them. */
    const trusted = new Set<string>()
    const rejected = new Set<string>()
    const incremental = opts.mode === 'auto' && Boolean(state.lastSuccessAt) && !episodes.every((e) => e.source === 'demo')
    const cutoff = state.lastSuccessAt ? new Date(state.lastSuccessAt).getTime() - 2 * 24 * HOUR : 0
    state.resume ??= {}
    state.playlists ??= {}
    // New resume positions are only saved once every video found on the walked pages has been
    // fetched and merged, so a mid-run quota error never skips past unprocessed pages.
    const pendingResume = new Map<string, string | null>()
    const pendingFullAt: (() => void)[] = []

    type Source = { kind: 'channel' | 'playlist'; id: string; playlistId: string; doneFull: boolean }
    const sources: Source[] = []
    for (const channelId of opts.channelIds) {
      let uploads = state.channels[channelId]?.uploadsPlaylistId
      if (!uploads) {
        uploads = await client.getUploadsPlaylistId(channelId)
        state.channels[channelId] = { uploadsPlaylistId: uploads, lastFullSyncAt: null }
      }
      sources.push({ kind: 'channel', id: channelId, playlistId: uploads, doneFull: Boolean(state.channels[channelId].lastFullSyncAt) })
    }
    for (const playlistId of opts.playlistIds ?? []) {
      state.playlists[playlistId] ??= { lastFullSyncAt: null }
      sources.push({ kind: 'playlist', id: playlistId, playlistId, doneFull: Boolean(state.playlists[playlistId].lastFullSyncAt) })
    }

    for (const src of sources) {
      const ch = {
        channelId: src.id,
        source: src.kind,
        playlistId: src.playlistId,
        pagesRead: 0,
        itemsSeen: 0,
        stoppedAtKnown: false,
        truncated: false,
        resumedFromSavedPosition: false,
        completedFullWalk: false,
      }
      report.channels.push(ch)
      const saved = state.resume[src.playlistId]

      /**
       * Reads pages from `startToken`; returns the token where it stopped (null = reached the end).
       * Each pass has its own page budget, so the head pass can never starve the backfill.
       */
      const walk = async (startToken: string | undefined, stopAtKnown: boolean): Promise<string | null> => {
        let pageToken = startToken
        let pages = 0
        do {
          if (pages >= opts.maxPagesPerRun) {
            if (!stopAtKnown) ch.truncated = true
            return pageToken ?? null
          }
          pages++
          const page = await client.listPlaylistPage(src.playlistId, pageToken)
          ch.pagesRead++
          let reachedKnown = false
          for (const item of page.items ?? []) {
            const vid = item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId
            if (!vid) continue
            ch.itemsSeen++
            const publishedAt = new Date(item.contentDetails?.videoPublishedAt ?? item.snippet?.publishedAt ?? 0).getTime()
            const epNum = known.get(vid)
            if (epNum === undefined) {
              if (rejected.has(vid) || toFetch.has(vid)) {
                if (src.kind === 'playlist') trusted.add(vid)
                continue
              }
              // Skip obvious non-episodes (clips, promos, other shows) without spending videos.list quota.
              const title = item.snippet?.title
              if (title) {
                const reason = prefilterTitle(title, src.kind === 'playlist' ? { ...opts.normalize, titleFilter: null } : opts.normalize)
                if (reason) {
                  rejected.add(vid)
                  report.unmatched.push({ videoId: vid, title, reason })
                  continue
                }
              }
              toFetch.add(vid)
              if (src.kind === 'playlist') trusted.add(vid)
              continue
            }
            const ep = map.get(epNum)
            // Title changed on YouTube → refetch just this video to update metadata.
            if (ep && ep.source === 'youtube' && ep.primaryVideoId === vid && item.snippet?.title && displayTitle(item.snippet.title) !== ep.title) {
              toFetch.add(vid)
            } else {
              report.duplicatesSkipped.push(vid)
            }
            if (stopAtKnown && publishedAt && publishedAt < cutoff) reachedKnown = true
          }
          pageToken = page.nextPageToken
          if (reachedKnown) {
            ch.stoppedAtKnown = true
            return null
          }
        } while (pageToken)
        return null
      }

      // 1. Head pass: newest uploads only (channels sorted newest-first, already walked once).
      const headPass = src.kind === 'channel' && Boolean(state.lastSuccessAt) && opts.mode !== 'full' && (src.doneFull || Boolean(saved))
      if (headPass) await walk(undefined, true)

      // 2. Deep pass: full walk, continuing from the saved position when there is one.
      const deepPass = src.kind === 'playlist' || opts.mode === 'full' || !src.doneFull || !incremental
      if (deepPass) {
        ch.resumedFromSavedPosition = Boolean(saved)
        const stoppedAt = await walk(saved, false)
        pendingResume.set(src.playlistId, stoppedAt)
        if (stoppedAt) {
          log(`  ⚠ ${src.id}: page cap (${opts.maxPagesPerRun}) reached; the next run continues from here.`)
        } else {
          ch.completedFullWalk = true
          const at = now().toISOString()
          pendingFullAt.push(() => {
            if (src.kind === 'channel') state.channels[src.id].lastFullSyncAt = at
            else state.playlists![src.id].lastFullSyncAt = at
          })
        }
      }
      log(
        `  • ${src.kind} ${src.id}: ${ch.pagesRead} page(s)${ch.resumedFromSavedPosition ? ' (resumed)' : ''}, ${ch.itemsSeen} items, ${toFetch.size} to fetch`,
      )
    }

    // Fetch + merge in batches of 50 so partial progress survives a mid-run quota error.
    const ids = [...toFetch]
    for (let i = 0; i < ids.length; i += 50) {
      const videos = await client.getVideos(ids.slice(i, i + 50))
      const accepted: NormalizedVideo[] = []
      for (const v of videos) {
        const n = normalizeVideo(v, trusted.has(v.id) ? { ...opts.normalize, titleFilter: null } : opts.normalize)
        if (n.rejected) report.unmatched.push({ videoId: n.videoId, title: n.title, reason: n.rejected })
        else accepted.push(n)
      }
      // First real sync replaces the bundled demo dataset.
      if (accepted.length && episodes.some((e) => e.source === 'demo')) {
        const before = episodes.length
        episodes = episodes.filter((e) => e.source !== 'demo')
        storylines = storylines.filter((s) => s.category !== 'Demo')
        report.demoRecordsRemoved = before - episodes.length
        log(`  • Replaced ${report.demoRecordsRemoved} demo records with official data`)
      }
      mergeVideos(accepted)
    }

    // Everything found was processed: now it is safe to move the saved positions forward.
    for (const [playlistId, token] of pendingResume) {
      if (token) state.resume[playlistId] = token
      else delete state.resume[playlistId]
    }
    for (const mark of pendingFullAt) mark()
  }

  function channelRank(channelId: string) {
    const i = opts.channelIds.indexOf(channelId)
    return i === -1 ? opts.channelIds.length : i
  }

  function mergeVideos(videos: NormalizedVideo[]) {
    const map = byNumber()
    const syncedAt = now().toISOString()
    // Best candidates first: embeddable, full-length, primary channel, longest.
    const ordered = [...videos].sort(
      (a, b) =>
        Number(b.embeddable) - Number(a.embeddable) ||
        Number(b.isFull) - Number(a.isFull) ||
        channelRank(a.channelId) - channelRank(b.channelId) ||
        b.duration - a.duration,
    )
    for (const v of ordered) {
      const n = v.episodeNumber as number
      const ep = map.get(n)
      if (!ep) {
        const created: Episode = {
          episodeNumber: n,
          title: displayTitle(v.title),
          description: v.description,
          releaseDate: v.releaseDate,
          duration: v.duration,
          thumbnailUrl: v.thumbnailUrl,
          primaryVideoId: v.videoId,
          alternativeVideoIds: [],
          storylineId: null,
          characterIds: [],
          tags: v.isFull ? [] : ['short-version'],
          isFeatured: false,
          isPublished: true,
          youtubeViewCount: v.viewCount,
          platformPlays: 0,
          source: 'youtube',
          syncedAt,
          createdAt: syncedAt,
          updatedAt: syncedAt,
        }
        episodes.push(created)
        map.set(n, created)
        changed.add(n)
        report.added.push(n)
        continue
      }
      if (ep.primaryVideoId === v.videoId) {
        const manual = ep.source === 'manual'
        const next: Episode = {
          ...ep,
          title: manual ? ep.title : displayTitle(v.title),
          description: manual ? ep.description : v.description,
          thumbnailUrl: v.thumbnailUrl || ep.thumbnailUrl,
          duration: v.duration || ep.duration,
          youtubeViewCount: v.viewCount,
          syncedAt,
        }
        const diff = ['title', 'description', 'thumbnailUrl', 'duration'].some(
          (k) => next[k as keyof Episode] !== ep[k as keyof Episode],
        )
        Object.assign(ep, next, diff ? { updatedAt: syncedAt } : {})
        changed.add(n)
        ;(diff ? report.updated : report.unchanged).push(n)
        continue
      }
      if (ep.alternativeVideoIds.includes(v.videoId)) {
        report.duplicatesSkipped.push(v.videoId)
        continue
      }
      const currentIsFull = ep.duration >= opts.normalize.minFullEpisodeSeconds
      // Promote a full, embeddable upload when the current primary is a short/clip,
      // or when the upload is newer than the current primary (latest full episode wins).
      const isNewerFull = v.isFull && v.embeddable && currentIsFull && v.releaseDate > ep.releaseDate
      if (!ep.primaryVideoId || (v.isFull && v.embeddable && !currentIsFull) || isNewerFull) {
        if (ep.primaryVideoId) {
          report.primarySwaps.push({ episodeNumber: n, from: ep.primaryVideoId, to: v.videoId })
          ep.alternativeVideoIds = [ep.primaryVideoId, ...ep.alternativeVideoIds].slice(0, 10)
        }
        Object.assign(ep, {
          primaryVideoId: v.videoId,
          duration: v.duration,
          thumbnailUrl: v.thumbnailUrl,
          title: ep.source === 'manual' ? ep.title : displayTitle(v.title),
          description: ep.source === 'manual' ? ep.description : v.description || ep.description,
          tags: ep.tags.filter((t) => t !== 'short-version'),
          youtubeViewCount: Math.max(ep.youtubeViewCount ?? 0, v.viewCount),
          syncedAt,
          updatedAt: syncedAt,
        })
      } else if (v.isFull && v.embeddable) {
        // Only full, embeddable episodes are kept as fallbacks; clips would play in the player instead of the episode.
        ep.alternativeVideoIds = [...ep.alternativeVideoIds, v.videoId].slice(0, 10)
        ep.updatedAt = syncedAt
        report.alternativesAdded.push({ episodeNumber: n, videoId: v.videoId })
      }
      changed.add(n)
      report.updated.push(n)
    }
  }

  /** Re-fetch metadata older than refreshDays (YouTube API Services data-freshness policy). */
  async function refreshStale() {
    const limitMs = opts.refreshDays * 24 * HOUR
    const stale = episodes.filter(
      (e) => e.source === 'youtube' && (!e.syncedAt || now().getTime() - new Date(e.syncedAt).getTime() > limitMs),
    )
    log(`  • ${stale.length} episode(s) with metadata older than ${opts.refreshDays} days`)
    if (!stale.length) return
    const ids = stale.flatMap((e) => [e.primaryVideoId, ...e.alternativeVideoIds]).filter(Boolean)
    const maxIds = Math.max(0, (quota.remaining - 5) * 50)
    const videos = await client.getVideos(ids.slice(0, maxIds))
    const fetched = new Set(ids.slice(0, maxIds))
    const found = new Map(videos.map((v) => [v.id, normalizeVideo(v, opts.normalize)]))
    const syncedAt = now().toISOString()
    for (const ep of stale) {
      if (!fetched.has(ep.primaryVideoId)) continue
      // Drop IDs YouTube no longer returns (deleted / private).
      const gone = [ep.primaryVideoId, ...ep.alternativeVideoIds].filter((id) => id && !found.has(id))
      for (const id of gone) report.removedUnavailable.push({ episodeNumber: ep.episodeNumber, videoId: id })
      ep.alternativeVideoIds = ep.alternativeVideoIds.filter((id) => found.has(id))
      if (!found.has(ep.primaryVideoId)) ep.primaryVideoId = ep.alternativeVideoIds.shift() ?? ''
      const primary = found.get(ep.primaryVideoId)
      if (!primary) {
        ep.isPublished = false
        report.unpublished.push(ep.episodeNumber)
      } else {
        ep.title = ep.source === 'manual' ? ep.title : displayTitle(primary.title)
        ep.description = ep.source === 'manual' ? ep.description : primary.description
        ep.thumbnailUrl = primary.thumbnailUrl
        ep.duration = primary.duration
        ep.youtubeViewCount = primary.viewCount
        report.updated.push(ep.episodeNumber)
      }
      ep.syncedAt = syncedAt
      ep.updatedAt = syncedAt
      changed.add(ep.episodeNumber)
    }
  }
}
