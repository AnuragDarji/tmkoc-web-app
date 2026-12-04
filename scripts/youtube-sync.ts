/**
 * npm run youtube:sync               incremental sync (initial full fetch on first run)
 * npm run youtube:sync -- --full     re-walk all uploads (still only fetches NEW video details)
 * npm run youtube:sync -- --refresh-stale   refresh metadata older than YOUTUBE_METADATA_REFRESH_DAYS
 * npm run youtube:sync -- --force    ignore YOUTUBE_SYNC_INTERVAL_HOURS
 * npm run youtube:sync -- --dry-run  fetch + report, write nothing
 * npm run youtube:sync -- --no-db    update JSON only (skip MongoDB)
 * npm run youtube:quota              show quota usage, last runs and sync logs (0 API calls)
 */
import path from 'node:path'
import { loadEnv, parseArgs } from './lib/env'
import { fileStore, runSync, type SyncReport } from './lib/sync-core'
import { DATA_DIR } from './lib/dataset'
import { QuotaTracker } from '../src/lib/youtube/quota'
import { DEFAULT_EPISODE_NUMBER_REGEX, DEFAULT_TITLE_FILTER } from '../src/lib/youtube/normalize'

loadEnv()
const { flags } = parseArgs()
const store = fileStore(DATA_DIR)

function status() {
  const state = store.readState()
  const budget = Number(process.env.YOUTUBE_DAILY_QUOTA_BUDGET) || 8000
  const q = new QuotaTracker(state.quota, budget)
  console.log('\n  YouTube synchronisation status\n  ──────────────────────────────')
  console.log(`  Last success     ${state.lastSuccessAt ?? 'never'}`)
  console.log(`  Last attempt     ${state.lastAttemptAt ?? 'never'}`)
  console.log(`  Last error       ${state.lastError ? `${state.lastError.kind}: ${state.lastError.message}` : 'none'}`)
  console.log(`  Quota today (PT) ${q.ledger.used}/${budget} units · ${q.ledger.requests} requests${q.isExhausted ? ' · EXHAUSTED' : ''}`)
  for (const [op, v] of Object.entries(q.ledger.byOperation)) console.log(`     ${op.padEnd(20)} ${v.requests} req · ${v.units} units`)
  console.log('\n  Recent quota (by Pacific date)')
  for (const h of state.quotaHistory.slice(-7)) console.log(`     ${h.date}  ${String(h.used).padStart(5)} units  ${h.requests} req`)
  console.log('\n  Recent runs')
  for (const r of state.runs.slice(-10))
    console.log(`     ${r.at}  ${r.status.padEnd(8)} ${r.mode.padEnd(13)} +${r.added} ~${r.updated} =${r.unchanged} ?${r.unmatched}  ${r.unitsUsed}u  ${r.message ?? ''}`)
  const pending = Object.keys(state.resume ?? {})
  if (pending.length) console.log(`\n  Backfill in progress (continues next run): ${pending.join(', ')}`)
  console.log(`\n  Detailed reports: ${path.join(DATA_DIR, 'sync-reports')}\n`)
}

async function syncDatabase(report: SyncReport) {
  if (flags['no-db'] || flags['dry-run']) return
  if (!process.env.MONGODB_URI) {
    console.log('  • MONGODB_URI not set — JSON updated; run `npm run episodes:import` later to load MongoDB.')
    return
  }
  const { connect, disconnect, upsertCharacters, upsertEpisodes, upsertStorylines } = await import('./lib/db')
  const { EpisodeModel, StorylineModel } = await import('../src/models')
  await connect()
  try {
    if (report.demoRecordsRemoved) {
      const del = await EpisodeModel.deleteMany({ source: 'demo' })
      await StorylineModel.deleteMany({ category: 'Demo' })
      console.log(`  • MongoDB: removed ${del.deletedCount} demo episodes`)
    }
    const changed = new Set(report.changedEpisodeNumbers)
    const list = store.readEpisodes().filter((e) => changed.has(e.episodeNumber))
    const res = await upsertEpisodes(list)
    await upsertStorylines(store.readStorylines())
    await upsertCharacters(store.readCharacters())
    console.log(`  • MongoDB: ${res.upserted} inserted, ${res.modified} updated`)
  } finally {
    await disconnect()
  }
  const { notifyRevalidate } = await import('./lib/revalidate')
  const changed = report.changedEpisodeNumbers
  await notifyRevalidate(
    changed.length || report.demoRecordsRemoved
      ? ['episodes', 'stats', 'popularity', 'storylines', ...(report.demoRecordsRemoved ? ['catalog'] : []), ...changed.map((n) => `episode:${n}`)]
      : [],
  )
}

async function main() {
  if (flags.status) return status()
  const apiKey = process.env.YOUTUBE_API_KEY ?? ''
  const list = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const channelIds = list(process.env.YOUTUBE_CHANNEL_IDS)
  const playlistIds = list(process.env.YOUTUBE_PLAYLIST_IDS)
  if (!apiKey || (!channelIds.length && !playlistIds.length)) {
    console.error('✗ Set YOUTUBE_API_KEY and YOUTUBE_CHANNEL_IDS (and/or YOUTUBE_PLAYLIST_IDS) in .env.local (see README → YouTube API setup).')
    process.exit(1)
  }
  // Unset → sensible default; set to an empty value ("YOUTUBE_TITLE_FILTER=") → no filter.
  const filter = (process.env.YOUTUBE_TITLE_FILTER ?? DEFAULT_TITLE_FILTER).trim()
  const mode = flags['refresh-stale'] ? 'refresh-stale' : flags.full ? 'full' : 'auto'
  console.log(`\n  ▸ YouTube sync (${mode}${flags['dry-run'] ? ', dry run' : ''})`)

  const report = await runSync(store, {
    apiKey,
    channelIds,
    playlistIds,
    mode,
    force: Boolean(flags.force) || mode !== 'auto',
    dryRun: Boolean(flags['dry-run']),
    normalize: {
      titleFilter: filter ? new RegExp(filter, 'iu') : null,
      episodeNumberRegex: new RegExp(process.env.YOUTUBE_EPISODE_NUMBER_REGEX || DEFAULT_EPISODE_NUMBER_REGEX, 'iu'),
      minFullEpisodeSeconds: Number(process.env.YOUTUBE_MIN_FULL_EPISODE_SECONDS) || 900,
    },
    quotaBudget: Number(process.env.YOUTUBE_DAILY_QUOTA_BUDGET) || 8000,
    maxPagesPerRun: Number(process.env.YOUTUBE_MAX_PAGES_PER_RUN) || 400,
    intervalHours: Number(process.env.YOUTUBE_SYNC_INTERVAL_HOURS) || 6,
    refreshDays: Number(process.env.YOUTUBE_METADATA_REFRESH_DAYS) || 30,
    cacheDir: path.join(DATA_DIR, '.cache', 'youtube'),
    cacheTtlMinutes: Number(process.env.YOUTUBE_CACHE_TTL_MINUTES) || 60,
    log: (m) => console.log(m),
  })

  console.log(`\n  ${report.status.toUpperCase()}: ${report.message}`)
  console.log(`  Quota: ${report.quota.usedThisRun} units this run · ${report.quota.usedToday}/${report.quota.budget} today`)
  console.log(`  Requests: ${report.network.requests} network · ${report.network.cacheHits} cache hits · ${report.network.retries} retries`)
  if (report.unmatched.length) console.log(`  Unmatched videos (not episodes / no number): ${report.unmatched.length} — see sync report`)

  if (report.status === 'success' || report.status === 'partial') await syncDatabase(report)
  if (report.status === 'failed') process.exit(2)
  if (report.status === 'partial') process.exit(3)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
