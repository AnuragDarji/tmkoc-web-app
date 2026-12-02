import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileStore, runSync, type SyncOptions } from '../scripts/lib/sync-core'
import { fakeYouTube, tmpDataDir, vid, type FakeVideo } from './helpers'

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
