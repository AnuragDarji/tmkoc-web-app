/**
 * Generates the bundled DEMO dataset so the site is browsable before you connect
 * your YouTube API key. Demo records carry source:"demo", have NO video IDs and are
 * replaced automatically by the first real `npm run youtube:sync`.
 *
 *   npm run demo:seed            # 600 demo episodes
 *   npm run demo:seed -- --count 3000
 */
import { parseArgs } from './lib/env'
import { autoLinkCharacters, readCharacters, writeEpisodes, writeJsonFile, FILES } from './lib/dataset'
import type { Episode, Storyline } from '../src/types'

const { flags } = parseArgs()
const COUNT = Math.max(12, Number(flags.count) || 600)

function* weekdays(startIso: string) {
  const d = new Date(`${startIso}T00:00:00Z`)
  for (;;) {
    const day = d.getUTCDay()
    if (day !== 0 && day !== 6) yield d.toISOString().slice(0, 10)
    d.setUTCDate(d.getUTCDate() + 1)
  }
}

// Deterministic pseudo-random so the dataset is stable between runs.
let s = 20080728
const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)

const dates = weekdays('2008-07-28')
const episodes: Episode[] = []
for (let n = 1; n <= COUNT; n++) {
  episodes.push({
    episodeNumber: n,
    title: `Episode ${n}`,
    description:
      'Demo catalogue record — no official metadata yet. Add your YouTube Data API key and run `npm run youtube:sync` to replace demo records with official episode titles, descriptions, thumbnails and video IDs.',
    releaseDate: dates.next().value as string,
    duration: 1140 + Math.floor(rand() * 300),
    thumbnailUrl: '',
    primaryVideoId: '',
    alternativeVideoIds: [],
    storylineId: null,
    characterIds: [],
    tags: ['demo'],
    isFeatured: n === COUNT,
    isPublished: true,
    youtubeViewCount: 0,
    platformPlays: 0,
    source: 'demo',
    syncedAt: null,
  })
}

const arcs: Array<[string, string, number, number]> = [
  ['sample-arc-opening-chapter', 'Sample Arc · The Opening Chapter', 1, 6],
  ['sample-arc-society-meeting', 'Sample Arc · A Society Meeting', 7, 12],
  ['sample-arc-festival-season', 'Sample Arc · Festival Season', 41, 48],
  ['sample-arc-monsoon-days', 'Sample Arc · Monsoon Days', 120, 126],
  ['sample-arc-the-long-trip', 'Sample Arc · The Long Trip', 250, 259],
  ['sample-arc-new-year', 'Sample Arc · New Year in Gokuldham', 380, 386],
]
const storylines: Storyline[] = arcs
  .filter(([, , start]) => start <= COUNT)
  .map(([slug, title, start, end]) => {
    const last = Math.min(end, COUNT)
    const ids = Array.from({ length: last - start + 1 }, (_, i) => start + i)
    for (const n of ids) episodes[n - 1].storylineId = slug
    return {
      slug,
      title,
      description:
        'Demonstration storyline grouping sequential demo episodes. Curate real story arcs in data/storylines.json or with `npm run admin -- storyline:create`.',
      coverImage: '',
      startEpisode: start,
      endEpisode: last,
      episodeIds: ids,
      characterIds: [],
      category: 'Demo',
    }
  })

autoLinkCharacters(episodes, readCharacters())
writeEpisodes(episodes)
writeJsonFile(FILES.storylines, storylines)
console.log(`✓ Wrote ${episodes.length} demo episodes and ${storylines.length} demo storylines to /data`)
