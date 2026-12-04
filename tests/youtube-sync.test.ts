import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileStore, runSync, type SyncOptions } from '../scripts/lib/sync-core'
import { fakeYouTube, tmpDataDir, vid, type FakeVideo } from './helpers'
import { DEFAULT_EPISODE_NUMBER_REGEX } from '../src/lib/youtube/normalize'

const CH = 'UCprimary000000000000000'
const ALT = 'UCsecondary0000000000000'

function opts(transport: SyncOptions['transport'], extra: Partial<SyncOptions> = {}): SyncOptions {
  return {
    apiKey: 'test-key',
    channelIds: [CH, ALT],
    normalize: {
      titleFilter: /taarak mehta/i,
      episodeNumberRegex: /(?:full\s+)?ep(?:isode)?\.?\s*(?:no\.?\s*)?#?\s*(\d{1,5})/i,
      minFullEpisodeSeconds: 900,
    },
    quotaBudget: 1000,
    maxPagesPerRun: 50,
    intervalHours: 6,
    refreshDays: 30,
    mode: 'auto',
    transport,
    baseDelayMs: 1,
    ...extra,
  }
}

function catalog(count: number, start = 1): FakeVideo[] {
  return Array.from({ length: count }, (_, i) => {
    const n = start + i
    return {
      id: vid(n),
      title: `Jethalal's Big Day | Taarak Mehta Ka Ooltah Chashmah | Full Episode ${n}`,
      publishedAt: new Date(Date.UTC(2024, 0, 1) + n * 86400000).toISOString(),
    }
  })
}

test('initial sync: fetches all, replaces demo data, uses batch requests and records quota', async () => {
  const dir = tmpDataDir({
    episodes: [{ episodeNumber: 1, title: 'Episode 1', description: '', releaseDate: '2008-07-28', duration: 0, thumbnailUrl: '', primaryVideoId: '', alternativeVideoIds: [], storylineId: null, characterIds: [], tags: [], isFeatured: false, isPublished: true, source: 'demo' }],
    characters: [{ slug: 'jethalal-gada', name: 'Jethalal', description: '', imageUrl: '', aliases: ['jethalal'], relatedEpisodeIds: [] }],
  })
  const store = fileStore(dir)
  const extras: FakeVideo[] = [
    { id: 'shortclip01', title: 'Funny moment | Taarak Mehta Ka Ooltah Chashmah | Ep 5', publishedAt: '2024-01-10T00:00:00Z', duration: 'PT8M' },
    { id: 'notanepisod', title: 'Behind the scenes interview', publishedAt: '2024-01-11T00:00:00Z' },
  ]
  const yt = fakeYouTube({ [CH]: catalog(120), [ALT]: extras })
  const report = await runSync(store, opts(yt.transport))

  assert.equal(report.status, 'success')
  assert.equal(report.added.length, 120)
  assert.equal(report.demoRecordsRemoved, 1)
  assert.deepEqual(report.alternativesAdded, [{ episodeNumber: 5, videoId: 'shortclip01' }])
  assert.equal(report.unmatched.length, 1)
  // 2 channels.list + 3 + 1 playlist pages + ceil(122/50)=3 videos.list = 9 units
  assert.equal(report.quota.usedThisRun, 9)
  assert.equal(yt.calls.length, 9)
  assert.ok(yt.calls.every((u) => !u.includes('/search')), 'search.list must never be used')

  const eps = store.readEpisodes()
  assert.equal(eps.length, 120)
  assert.ok(eps.every((e) => e.source === 'youtube'))
  const ep5 = eps.find((e) => e.episodeNumber === 5)!
  assert.equal(ep5.primaryVideoId, vid(5))
  assert.deepEqual(ep5.alternativeVideoIds, ['shortclip01'])
  assert.equal(ep5.title, "Jethalal's Big Day")
  assert.equal(ep5.duration, 21 * 60 + 30)
  assert.ok(ep5.characterIds.includes('jethalal-gada'), 'characters auto-linked by alias')
  const state = store.readState()
  assert.ok(state.lastSuccessAt)
  assert.equal(state.channels[CH].uploadsPlaylistId, `UU_${CH}`)
  assert.ok(fs.readdirSync(path.join(dir, 'sync-reports')).length >= 1)
})

test('incremental sync: stops at known videos, fetches only new ones, skips duplicates', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const base = catalog(200)
  const first = fakeYouTube({ [CH]: base, [ALT]: [] })
  await runSync(store, opts(first.transport, { now: () => new Date('2024-08-01T00:00:00Z') }))

  const withNew = [...base, ...catalog(3, 201).map((v) => ({ ...v, publishedAt: '2024-08-02T10:00:00Z' }))]
  const second = fakeYouTube({ [CH]: withNew, [ALT]: [] })
  const report = await runSync(store, opts(second.transport, { now: () => new Date('2024-08-02T12:00:00Z') }))

  assert.equal(report.status, 'success')
  assert.deepEqual(report.added, [201, 202, 203])
  assert.equal(report.channels[0].pagesRead, 1, 'stopped after the first page of known videos')
  assert.ok(report.channels[0].stoppedAtKnown)
  assert.ok(report.duplicatesSkipped.length >= 47)
  // channel IDs cached in state → no channels.list; 2 playlist pages (1 per channel) + 1 videos.list
  assert.equal(report.quota.usedThisRun, 3)
  const videoCalls = second.calls.filter((u) => u.includes('/videos?'))
  assert.equal(videoCalls.length, 1)
  assert.equal(new URL(videoCalls[0]).searchParams.get('id')!.split(',').length, 3)
  assert.equal(store.readEpisodes().length, 203)
})

test('schedule: a run inside the interval is skipped with zero API calls', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const yt = fakeYouTube({ [CH]: catalog(5), [ALT]: [] })
  await runSync(store, opts(yt.transport, { now: () => new Date('2024-08-01T00:00:00Z') }))
  const before = yt.calls.length
  const r = await runSync(store, opts(yt.transport, { now: () => new Date('2024-08-01T02:00:00Z') }))
  assert.equal(r.status, 'skipped')
  assert.equal(yt.calls.length, before)
})

test('quota exhaustion: no retries, error persisted, later runs make zero calls until reset', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const quotaErr = { status: 403, body: { error: { message: 'quota', errors: [{ reason: 'quotaExceeded' }] } } }
  const yt = fakeYouTube({ [CH]: catalog(5), [ALT]: [] }, { failWith: (url) => (url.includes('/playlistItems') ? quotaErr : null) })
  const now = () => new Date('2024-08-01T15:00:00Z')
  const r = await runSync(store, opts(yt.transport, { now }))
  assert.equal(r.status, 'failed')
  assert.equal(yt.calls.filter((u) => u.includes('/playlistItems')).length, 1, 'quota errors must not be retried')
  const state = store.readState()
  assert.equal(state.lastError?.kind, 'quota')
  assert.ok(state.quota?.exhaustedOn)

  const callsBefore = yt.calls.length
  const again = await runSync(store, opts(yt.transport, { now, force: true }))
  assert.equal(again.status, 'skipped')
  assert.equal(yt.calls.length, callsBefore, 'no calls after exhaustion on the same Pacific day')

  const nextDay = await runSync(fileStore(dir), opts(fakeYouTube({ [CH]: catalog(5), [ALT]: [] }).transport, { now: () => new Date('2024-08-02T15:00:00Z'), force: true }))
  assert.equal(nextDay.status, 'success')
})

test('local budget guard stops before exceeding YOUTUBE_DAILY_QUOTA_BUDGET', async () => {
  const dir = tmpDataDir()
  const yt = fakeYouTube({ [CH]: catalog(300), [ALT]: [] })
  const r = await runSync(fileStore(dir), opts(yt.transport, { quotaBudget: 4 }))
  assert.equal(r.status, 'failed')
  assert.match(r.message, /budget/i)
  assert.ok(yt.calls.length <= 4)
})

test('transient 500 errors are retried with exponential backoff', async () => {
  const dir = tmpDataDir()
  let failures = 0
  const yt = fakeYouTube({ [CH]: catalog(3), [ALT]: [] }, {
    failWith: (url) => (url.includes('/videos?') && failures++ < 2 ? { status: 503, body: { error: { message: 'backend', errors: [{ reason: 'backendError' }] } } } : null),
  })
  const r = await runSync(fileStore(dir), opts(yt.transport))
  assert.equal(r.status, 'success')
  assert.equal(r.network.retries, 2)
  assert.equal(r.added.length, 3)
})

test('refresh-stale re-fetches old metadata and unpublishes deleted videos', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const vids = catalog(4)
  await runSync(store, opts(fakeYouTube({ [CH]: vids, [ALT]: [] }).transport, { now: () => new Date('2024-01-01T00:00:00Z') }))
  // Video 2 disappears from YouTube; 40 days later we refresh.
  const yt = fakeYouTube({ [CH]: vids.filter((v) => v.id !== vid(2)), [ALT]: [] })
  const r = await runSync(store, opts(yt.transport, { mode: 'refresh-stale', now: () => new Date('2024-02-10T00:00:00Z') }))
  assert.equal(r.status, 'success')
  assert.deepEqual(r.unpublished, [2])
  assert.equal(yt.calls.length, 1, 'one batched videos.list call')
  assert.equal(store.readEpisodes().find((e) => e.episodeNumber === 2)?.isPublished, false)
})

test('page cap: position is saved and the next run continues where it stopped (no endless restart)', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const yt = fakeYouTube({ [CH]: catalog(500), [ALT]: [] })
  const o = (now: string) => opts(yt.transport, { maxPagesPerRun: 4, now: () => new Date(now) })

  const r1 = await runSync(store, o('2025-08-01T00:00:00Z'))
  assert.equal(r1.added.length, 200, 'first run reads 4 pages × 50')
  assert.ok(r1.channels[0].truncated)
  assert.equal(store.readState().resume?.[`UU_${CH}`], '200')

  const r2 = await runSync(store, o('2025-08-01T12:00:00Z'))
  assert.ok(r2.channels[0].resumedFromSavedPosition)
  assert.equal(r2.added.length, 200, 'second run continues with older uploads')
  assert.equal(r2.channels[0].pagesRead, 5, '1 head page (stops at known uploads) + 4 backfill pages')

  const r3 = await runSync(store, o('2025-08-02T00:00:00Z'))
  assert.equal(r3.added.length, 100)
  assert.ok(r3.channels[0].completedFullWalk)
  assert.equal(store.readState().resume?.[`UU_${CH}`], undefined, 'resume cleared once the walk completes')
  assert.ok(store.readState().channels[CH].lastFullSyncAt)
  assert.equal(store.readEpisodes().length, 500)
})

test('quota error mid-run keeps the old resume position (nothing is skipped)', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const quotaErr = { status: 403, body: { error: { message: 'quota', errors: [{ reason: 'quotaExceeded' }] } } }
  const yt = fakeYouTube({ [CH]: catalog(300), [ALT]: [] }, { failWith: (url) => (url.includes('/videos?') ? quotaErr : null) })
  const r = await runSync(store, opts(yt.transport, { maxPagesPerRun: 2 }))
  assert.equal(r.status, 'failed')
  assert.equal(store.readState().resume?.[`UU_${CH}`], undefined)
})

test('non-episode titles are rejected from playlist data without spending videos.list quota', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const noise: FakeVideo[] = Array.from({ length: 120 }, (_, i) => ({
    id: `noise${String(i).padStart(6, '0')}`,
    title: i % 2 ? `Wagle Ki Duniya | Ep ${i + 1}` : `Best of Jethalal | Taarak Mehta Ka Ooltah Chashmah`,
    publishedAt: new Date(Date.UTC(2023, 0, 1) + i * 3600000).toISOString(),
  }))
  const yt = fakeYouTube({ [CH]: [...catalog(10), ...noise], [ALT]: [] })
  const report = await runSync(store, opts(yt.transport))
  assert.equal(report.added.length, 10)
  assert.equal(report.unmatched.length, 120)
  const videoCalls = yt.calls.filter((u) => u.includes('/videos?'))
  assert.equal(videoCalls.length, 1, 'only the 10 real episodes were fetched')
  assert.equal(new URL(videoCalls[0]).searchParams.get('id')!.split(',').length, 10)
})

test('curated playlists: walked in full and exempt from the show-name filter', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  const PL = 'PLfullEpisodes000000000000000000'
  const old: FakeVideo[] = Array.from({ length: 60 }, (_, i) => ({
    id: `old${String(i + 1000).padStart(8, '0')}`,
    title: `Society Meeting | Ep - ${1000 + i}`, // no show name, dash before the number
    publishedAt: new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString(),
  }))
  const yt = fakeYouTube({ [CH]: catalog(5), [ALT]: [], [PL]: old })
  const base = opts(yt.transport, { playlistIds: [PL] })
  const report = await runSync(store, {
    ...base,
    normalize: { ...base.normalize, episodeNumberRegex: new RegExp(DEFAULT_EPISODE_NUMBER_REGEX, 'iu') },
  })
  assert.equal(report.status, 'success')
  assert.equal(report.added.length, 65)
  assert.ok(store.readState().playlists?.[PL]?.lastFullSyncAt)
  assert.ok(store.readEpisodes().some((e) => e.episodeNumber === 1059))
})

test('head pass cannot use up the backfill budget', async () => {
  const dir = tmpDataDir()
  const store = fileStore(dir)
  // Uploads dated after "now": the head pass never meets the date cutoff and reads its full budget.
  const yt = fakeYouTube({ [CH]: catalog(500), [ALT]: [] })
  const o = (now: string) => opts(yt.transport, { maxPagesPerRun: 4, now: () => new Date(now) })
  await runSync(store, o('2024-08-01T00:00:00Z'))
  const r2 = await runSync(store, o('2024-08-01T12:00:00Z'))
  assert.ok(r2.channels[0].resumedFromSavedPosition)
  assert.equal(r2.added.length, 200)
})
