/**
 * Protected management CLI — runs only where you have the repo + credentials.
 * There is NO web admin: nothing here is reachable by visitors.
 * Every command updates the JSON dataset AND MongoDB (when MONGODB_URI is set).
 *
 *   npm run admin -- help
 */
import { loadEnv, parseArgs } from './lib/env'
import {
  FILES,
  readCharacters,
  readEpisodes,
  readStorylines,
  validateEpisodes,
  validateStorylines,
  writeEpisodes,
  writeJsonFile,
} from './lib/dataset'
import type { Episode, Storyline } from '../src/types'
import { slugify, youtubeThumb } from '../src/utils/format'

loadEnv()
const { flags, positional } = parseArgs()
const [command, target] = positional

const HELP = `
  Episode management
    episode:list [--limit 20]
    episode:show <number>
    episode:add --number 4821 --title "…" --video VIDEO_ID --date 2026-09-20 [--duration 1320] [--alt ID1,ID2] [--desc "…"]
    episode:edit <number> [--title …] [--desc …] [--date …] [--duration …] [--tags a,b] [--characters slug,slug]
    episode:videos <number> [--primary VIDEO_ID] [--alt ID1,ID2] [--add-alt ID] [--remove ID]
    episode:feature <number> [--only]      mark featured (--only clears other featured flags)
    episode:unfeature <number>
    episode:archive <number>               unpublish (kept in data, hidden from site)
    episode:restore <number>
    episode:delete <number> --yes          permanent delete

  Storylines
    storyline:list
    storyline:create --title "…" --start 100 --end 108 [--slug …] [--desc …] [--cover URL] [--characters a,b] [--category …]
    storyline:edit <slug> [--title …] [--desc …] [--cover …] [--characters a,b] [--category …]
    storyline:assign <slug> (--range 100-108 | --episodes 100,101,105)
    storyline:unassign <slug> --episodes 101,102
    storyline:delete <slug> --yes

  Characters
    character:link <slug> --episodes 1,2,3
    character:unlink <slug> --episodes 1,2

  Database
    indexes                                create/sync MongoDB indexes
    validate                               validate data/*.json
`

const list = (v: unknown) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const nums = (v: unknown) => list(v).map(Number).filter((n) => Number.isInteger(n) && n > 0)
const fail = (msg: string): never => {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

function rangeOrList(): number[] {
  if (flags.range) {
    const [a, b] = String(flags.range).split('-').map(Number)
    if (!a || !b || b < a) fail('--range must look like 100-108')
    return Array.from({ length: b - a + 1 }, (_, i) => a + i)
  }
  return nums(flags.episodes)
}

/** Validate → write JSON → mirror to MongoDB. */
async function commit(episodes: Episode[], changedEpisodes: number[], storylines?: Storyline[], removed: number[] = []) {
  const v = validateEpisodes(episodes.filter((e) => changedEpisodes.includes(e.episodeNumber)) as unknown as Record<string, unknown>[])
  if (v.invalid.length) fail(`Validation failed: ${v.invalid.map((i) => i.errors.join('; ')).join(' | ')}`)
  if (storylines) {
    const s = validateStorylines(storylines)
    if (!s.success) fail(`Storyline validation failed: ${s.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  }
  writeEpisodes(episodes)
  if (storylines) writeJsonFile(FILES.storylines, storylines)
  console.log(`✓ JSON updated (${changedEpisodes.length} episode(s)${storylines ? ', storylines' : ''})`)
  if (!process.env.MONGODB_URI) return console.log('  (MONGODB_URI not set — run `npm run episodes:import` to load MongoDB)')
  const db = await import('./lib/db')
  const { EpisodeModel, StorylineModel } = await import('../src/models')
  await db.connect()
  try {
    if (changedEpisodes.length) await db.upsertEpisodes(episodes.filter((e) => changedEpisodes.includes(e.episodeNumber)))
    if (removed.length) await EpisodeModel.deleteMany({ episodeNumber: { $in: removed } })
    if (storylines) {
      await db.upsertStorylines(storylines)
      await StorylineModel.deleteMany({ slug: { $nin: storylines.map((s) => s.slug) } })
    }
    console.log('✓ MongoDB updated')
  } finally {
    await db.disconnect()
  }
  const { notifyRevalidate } = await import('./lib/revalidate')
  await notifyRevalidate(['catalog'])
}

function findEpisode(episodes: Episode[], n: number) {
  return episodes.find((e) => e.episodeNumber === n) ?? fail(`Episode ${n} not found`)
}

async function main() {
  const episodes = readEpisodes()
  const storylines = readStorylines()
  const n = Number(target)

  switch (command) {
    case 'episode:list': {
      const limit = Number(flags.limit) || 20
      for (const e of [...episodes].reverse().slice(0, limit))
        console.log(`  #${String(e.episodeNumber).padStart(5)}  ${e.releaseDate}  ${e.primaryVideoId || '(no video)'}  ${e.isPublished ? '' : '[archived] '}${e.isFeatured ? '★ ' : ''}${e.title}`)
      return console.log(`  … ${episodes.length} total`)
    }
    case 'episode:show':
      return console.log(JSON.stringify(findEpisode(episodes, n), null, 2))
    case 'episode:add': {
      const num = Number(flags.number)
      if (episodes.some((e) => e.episodeNumber === num)) fail(`Episode ${num} already exists (use episode:edit)`)
      const video = String(flags.video ?? '')
      const ep: Episode = {
        episodeNumber: num,
        title: String(flags.title ?? ''),
        description: String(flags.desc ?? ''),
        releaseDate: String(flags.date ?? ''),
        duration: Number(flags.duration) || 0,
        thumbnailUrl: video ? youtubeThumb(video) : '',
        primaryVideoId: video,
        alternativeVideoIds: list(flags.alt),
        storylineId: null,
        characterIds: list(flags.characters),
        tags: list(flags.tags),
        isFeatured: false,
        isPublished: true,
        source: 'manual',
        syncedAt: null,
        createdAt: new Date().toISOString(),
      }
      episodes.push(ep)
      return commit(episodes, [num])
    }
    case 'episode:edit': {
      const ep = findEpisode(episodes, n)
      if (flags.title) ep.title = String(flags.title)
      if (flags.desc) ep.description = String(flags.desc)
      if (flags.date) ep.releaseDate = String(flags.date)
      if (flags.duration) ep.duration = Number(flags.duration)
      if (flags.tags) ep.tags = list(flags.tags)
      if (flags.characters) ep.characterIds = list(flags.characters)
      ep.source = 'manual' // protect manual edits from being overwritten by sync
      ep.updatedAt = new Date().toISOString()
      return commit(episodes, [n])
    }
    case 'episode:videos': {
      const ep = findEpisode(episodes, n)
      if (flags.primary) {
        const p = String(flags.primary)
        if (ep.primaryVideoId && ep.primaryVideoId !== p) ep.alternativeVideoIds = [ep.primaryVideoId, ...ep.alternativeVideoIds]
        ep.primaryVideoId = p
        ep.thumbnailUrl = youtubeThumb(p)
      }
      if (flags.alt !== undefined) ep.alternativeVideoIds = list(flags.alt)
      if (flags['add-alt']) ep.alternativeVideoIds = [...ep.alternativeVideoIds, String(flags['add-alt'])]
      if (flags.remove) ep.alternativeVideoIds = ep.alternativeVideoIds.filter((id) => id !== flags.remove)
      ep.alternativeVideoIds = [...new Set(ep.alternativeVideoIds.filter((id) => id !== ep.primaryVideoId))]
      return commit(episodes, [n])
    }
    case 'episode:feature':
    case 'episode:unfeature': {
      const changed = [n]
      if (command === 'episode:feature' && flags.only) {
        for (const e of episodes) {
          if (e.isFeatured && e.episodeNumber !== n) {
            e.isFeatured = false
            changed.push(e.episodeNumber)
          }
        }
      }
      findEpisode(episodes, n).isFeatured = command === 'episode:feature'
      return commit(episodes, changed)
    }
    case 'episode:archive':
    case 'episode:restore':
      findEpisode(episodes, n).isPublished = command === 'episode:restore'
      return commit(episodes, [n])
    case 'episode:delete': {
      if (!flags.yes) fail('Add --yes to permanently delete')
      findEpisode(episodes, n)
      return commit(episodes.filter((e) => e.episodeNumber !== n), [], undefined, [n])
    }
    case 'storyline:list':
      for (const s of storylines) console.log(`  ${s.slug.padEnd(40)} ${s.startEpisode}–${s.endEpisode}  (${s.episodeIds.length})  ${s.title}`)
      return
    case 'storyline:create': {
      const title = String(flags.title ?? '')
      const slug = String(flags.slug ?? slugify(title))
      if (storylines.some((s) => s.slug === slug)) fail(`Storyline ${slug} exists`)
      const start = Number(flags.start)
      const end = Number(flags.end)
      const ids = episodes.filter((e) => e.episodeNumber >= start && e.episodeNumber <= end).map((e) => e.episodeNumber)
      for (const e of episodes) if (ids.includes(e.episodeNumber)) e.storylineId = slug
      storylines.push({
        slug, title, description: String(flags.desc ?? ''), coverImage: String(flags.cover ?? ''),
        startEpisode: start, endEpisode: end, episodeIds: ids, characterIds: list(flags.characters),
        category: flags.category ? String(flags.category) : undefined,
      })
      return commit(episodes, ids, storylines)
    }
    case 'storyline:edit': {
      const s = storylines.find((x) => x.slug === target) ?? fail(`Storyline ${target} not found`)
      if (flags.title) s.title = String(flags.title)
      if (flags.desc) s.description = String(flags.desc)
      if (flags.cover !== undefined) s.coverImage = String(flags.cover === true ? '' : flags.cover)
      if (flags.characters) s.characterIds = list(flags.characters)
      if (flags.category) s.category = String(flags.category)
      return commit(episodes, [], storylines)
    }
    case 'storyline:assign':
    case 'storyline:unassign': {
      const s = storylines.find((x) => x.slug === target) ?? fail(`Storyline ${target} not found`)
      const ids = rangeOrList()
      if (!ids.length) fail('Provide --range or --episodes')
      for (const id of ids) {
        const e = findEpisode(episodes, id)
        e.storylineId = command === 'storyline:assign' ? s.slug : e.storylineId === s.slug ? null : e.storylineId
      }
      const set = new Set(s.episodeIds)
      ids.forEach((id) => (command === 'storyline:assign' ? set.add(id) : set.delete(id)))
      s.episodeIds = [...set].sort((a, b) => a - b)
      if (s.episodeIds.length) {
        s.startEpisode = s.episodeIds[0]
        s.endEpisode = s.episodeIds.at(-1) as number
      }
      return commit(episodes, ids, storylines)
    }
    case 'storyline:delete': {
      if (!flags.yes) fail('Add --yes to delete')
      const changed: number[] = []
      for (const e of episodes) {
        if (e.storylineId === target) {
          e.storylineId = null
          changed.push(e.episodeNumber)
        }
      }
      return commit(episodes, changed, storylines.filter((s) => s.slug !== target))
    }
    case 'character:link':
    case 'character:unlink': {
      if (!readCharacters().some((c) => c.slug === target)) fail(`Character ${target} not found in data/characters.json`)
      const ids = rangeOrList()
      for (const id of ids) {
        const e = findEpisode(episodes, id)
        e.characterIds =
          command === 'character:link' ? [...new Set([...e.characterIds, target])] : e.characterIds.filter((c) => c !== target)
      }
      return commit(episodes, ids)
    }
    case 'indexes': {
      const db = await import('./lib/db')
      await db.connect()
      try {
        console.log(`✓ Indexes synced for: ${(await db.ensureIndexes()).join(', ')}`)
      } finally {
        await db.disconnect()
      }
      return
    }
    case 'validate': {
      const v = validateEpisodes(episodes as unknown as Record<string, unknown>[])
      const s = validateStorylines(storylines)
      console.log(`  episodes: ${v.valid.length} valid, ${v.invalid.length} invalid, ${v.duplicateNumbers.length} duplicate numbers, ${v.duplicateVideoIds.length} duplicate video IDs`)
      console.log(`  storylines: ${s.success ? 'valid' : s.error.issues.length + ' issue(s)'}`)
      if (v.invalid.length || !s.success || v.duplicateNumbers.length) process.exit(1)
      return
    }
    default:
      console.log(HELP)
  }
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
