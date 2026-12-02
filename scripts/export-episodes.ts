/**
 * Export MongoDB → JSON (backup / synchronisation artifact).
 *
 *   npm run episodes:export                       # MongoDB → data/*.json
 *   npm run episodes:export -- --out backups/2026-12-01   # write to another folder
 *   npm run episodes:export -- --csv              # also write episodes.csv
 *   npm run episodes:export -- --from-json --csv  # no DB: convert data/episodes.json → CSV
 */
import fs from 'node:fs'
import path from 'node:path'
import { loadEnv, parseArgs } from './lib/env'
import { DATA_DIR, readCharacters, readEpisodes, readStorylines, toCsv, writeJsonFile } from './lib/dataset'
import type { Character, Episode, Storyline } from '../src/types'

loadEnv()
const { flags } = parseArgs()
const COLUMNS = [
  'episodeNumber', 'title', 'description', 'releaseDate', 'duration', 'thumbnailUrl', 'primaryVideoId',
  'alternativeVideoIds', 'storylineId', 'characterIds', 'tags', 'isFeatured', 'isPublished', 'source',
]

async function main() {
  const outDir = path.resolve(String(flags.out || DATA_DIR))
  let data: { episodes: Episode[]; storylines: Storyline[]; characters: Character[] }
  if (flags['from-json']) {
    data = { episodes: readEpisodes(), storylines: readStorylines(), characters: readCharacters() }
  } else {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI not set. Use --from-json to export the local dataset.')
    const db = await import('./lib/db')
    await db.connect()
    try {
      data = await db.exportAll()
    } finally {
      await db.disconnect()
    }
  }
  fs.mkdirSync(outDir, { recursive: true })
  writeJsonFile(path.join(outDir, 'episodes.json'), data.episodes)
  writeJsonFile(path.join(outDir, 'storylines.json'), data.storylines)
  writeJsonFile(path.join(outDir, 'characters.json'), data.characters)
  if (flags.csv) fs.writeFileSync(path.join(outDir, 'episodes.csv'), toCsv(data.episodes as unknown as Record<string, unknown>[], COLUMNS))
  console.log(`✓ Exported ${data.episodes.length} episodes, ${data.storylines.length} storylines, ${data.characters.length} characters → ${path.relative(process.cwd(), outDir) || '.'}`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
