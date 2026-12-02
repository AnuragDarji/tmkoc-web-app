/**
 * Import / restore data into MongoDB (and optionally the JSON dataset).
 *
 *   npm run episodes:import                          # data/*.json → MongoDB (initial import / restore)
 *   npm run episodes:import -- --file new.csv        # CSV or JSON file → JSON dataset (+ MongoDB if configured)
 *   npm run episodes:import -- --file x.json --mode skip-existing
 *   npm run episodes:import -- --file x.csv --dry-run   # validate only, write error report
 *
 * Modes: upsert (default) · skip-existing · replace
 * CSV columns: episodeNumber,title,description,releaseDate,duration,primaryVideoId,
 *              alternativeVideoIds(; separated),storylineId,characterIds,tags,isFeatured,isPublished,thumbnailUrl
 */
import fs from 'node:fs'
import path from 'node:path'
import { loadEnv, parseArgs } from './lib/env'
import {
  autoLinkCharacters,
  DATA_DIR,
  FILES,
  mergeEpisodes,
  parseCsv,
  readCharacters,
  readEpisodes,
  readStorylines,
  validateCharacters,
  validateEpisodes,
  validateStorylines,
  writeEpisodes,
  writeJsonFile,
  type MergeMode,
} from './lib/dataset'

loadEnv()
const { flags } = parseArgs()
const dryRun = Boolean(flags['dry-run'])
const mode = (String(flags.mode || 'upsert') as MergeMode)

function readRows(file: string): Record<string, unknown>[] {
  const text = fs.readFileSync(file, 'utf8')
  if (/\.csv$/i.test(file)) return parseCsv(text)
  const json = JSON.parse(text)
  return Array.isArray(json) ? json : json.episodes ?? []
}

function writeReport(report: unknown) {
  const file = path.join(DATA_DIR, 'import-reports', `import-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  writeJsonFile(file, report)
  return file
}

async function main() {
  const source = flags.file ? path.resolve(String(flags.file)) : FILES.episodes
  if (!fs.existsSync(source)) throw new Error(`File not found: ${source}`)
  const rows = readRows(source)
  const result = validateEpisodes(rows)
  console.log(`\n  ▸ Import from ${path.relative(process.cwd(), source)} (${rows.length} rows, mode=${mode}${dryRun ? ', dry run' : ''})`)
  console.log(`    valid ${result.valid.length} · invalid ${result.invalid.length} · duplicate numbers ${result.duplicateNumbers.length} · duplicate video IDs ${result.duplicateVideoIds.length}`)

  // Duplicate episode numbers inside the same file: keep the LAST occurrence and report.
  const dedup = new Map(result.valid.map((e) => [e.episodeNumber, e]))
  const incoming = [...dedup.values()]

  const sl = validateStorylines(readStorylines())
  const ch = validateCharacters(readCharacters())
  const reportBase = {
    at: new Date().toISOString(),
    source,
    mode,
    dryRun,
    invalid: result.invalid,
    duplicateNumbers: result.duplicateNumbers,
    duplicateVideoIds: result.duplicateVideoIds,
    storylineErrors: sl.success ? [] : sl.error.issues,
    characterErrors: ch.success ? [] : ch.error.issues,
  }

  if (result.invalid.length || result.duplicateNumbers.length || result.duplicateVideoIds.length) {
    const file = writeReport(reportBase)
    console.log(`    ⚠ Issues written to ${path.relative(process.cwd(), file)}`)
    for (const i of result.invalid.slice(0, 5)) console.log(`      row ${i.index} (#${String(i.episodeNumber)}): ${i.errors.join('; ')}`)
  }
  if (dryRun) return

  // External file → merge into JSON dataset first (JSON stays the backup of record).
  let finalList = incoming
  if (flags.file) {
    const merged = mergeEpisodes(readEpisodes(), incoming.map((e) => ({ ...e, source: e.source ?? 'import' })), mode)
    autoLinkCharacters(merged.list, readCharacters())
    writeEpisodes(merged.list)
    finalList = merged.list
    console.log(`    JSON: +${merged.added.length} added · ~${merged.updated.length} updated · =${merged.unchanged.length} unchanged · ${merged.skipped.length} skipped`)
  }

  if (!process.env.MONGODB_URI) {
    console.log('    MongoDB not configured (MONGODB_URI) — JSON dataset updated only.\n')
    return
  }
  const db = await import('./lib/db')
  await db.connect()
  try {
    await db.ensureIndexes()
    const { EpisodeModel } = await import('../src/models')
    if (mode === 'replace') await EpisodeModel.deleteMany({})
    let list = finalList
    if (mode === 'skip-existing') {
      const existing = new Set((await EpisodeModel.find({}, { episodeNumber: 1 }).lean()).map((d) => d.episodeNumber))
      list = list.filter((e) => !existing.has(e.episodeNumber))
    }
    const res = await db.upsertEpisodes(list)
    const s = await db.upsertStorylines(sl.success ? sl.data : [])
    const c = await db.upsertCharacters(ch.success ? ch.data : [])
    console.log(`    MongoDB: episodes +${res.upserted} inserted ~${res.modified} updated · storylines ${s} · characters ${c}\n`)
  } finally {
    await db.disconnect()
  }
  const { notifyRevalidate } = await import('./lib/revalidate')
  await notifyRevalidate(['catalog'])
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
