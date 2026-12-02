/**
 * Runs the real MongoDB discovery pipeline against an in-memory MongoDB-compatible
 * engine (mingo) and checks it returns the same results as the JSON repository logic.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { aggregate } from 'mingo'
import { buildEpisodeListPipeline } from '../src/lib/data/mongo-pipelines'
import { filterEpisodes, parseEpisodeNumberQuery, sortEpisodes } from '../src/lib/data/query-logic'
import type { Episode, EpisodeQuery } from '../src/types'

const episodes: Episode[] = JSON.parse(fs.readFileSync('data/episodes.json', 'utf8'))
// Give a few records extra variety (views, plays, characters, tags, archived).
episodes[10].youtubeViewCount = 900
episodes[20].platformPlays = 7
episodes[30].characterIds = ['bhide']
episodes[40].tags = ['garba special']
const docs = episodes.map((e, i) => ({ ...e, releaseDate: new Date(`${e.releaseDate}T00:00:00Z`), isArchived: i === 599 }))
const visible = episodes.filter((_, i) => i !== 599)

function viaMongo(q: EpisodeQuery & { page: number; limit: number }, related: number[] = []) {
  const [res] = aggregate(docs, buildEpisodeListPipeline(q, related) as never) as { items: { episodeNumber: number }[]; total: { n: number }[] }[]
  return { numbers: res.items.map((i) => i.episodeNumber), total: res.total[0]?.n ?? 0 }
}

function viaJson(q: EpisodeQuery & { page: number; limit: number }, related: number[] = []) {
  let sorted = sortEpisodes(filterEpisodes(visible, q, new Set(related)), q)
  const exact = q.q ? parseEpisodeNumberQuery(q.q) : null
  const hit = exact !== null ? sorted.find((e) => e.episodeNumber === exact) : undefined
  if (hit) sorted = [hit, ...sorted.filter((e) => e !== hit)]
  return { numbers: sorted.slice((q.page - 1) * q.limit, q.page * q.limit).map((e) => e.episodeNumber), total: sorted.length }
}

const cases: [string, EpisodeQuery & { page: number; limit: number }, number[]?][] = [
  ['newest', { sort: 'newest', page: 1, limit: 24 }],
  ['oldest page 3', { sort: 'oldest', page: 3, limit: 24 }],
  ['longest', { sort: 'longest', page: 1, limit: 10 }],
  ['most watched', { sort: 'most-watched', page: 1, limit: 5 }],
  ['shuffle seed 9', { sort: 'shuffle', seed: 9, page: 2, limit: 12 }],
  ['number search pins exact', { q: '42', sort: 'newest', page: 1, limit: 30 }],
  ['tag search', { q: 'garba', sort: 'newest', page: 1, limit: 10 }],
  ['year 2009', { year: 2009, sort: 'oldest', page: 1, limit: 50 }],
  ['storyline', { storyline: 'sample-arc-festival-season', sort: 'oldest', page: 1, limit: 50 }],
  ['character (tag + related list)', { character: 'bhide', sort: 'oldest', page: 1, limit: 50 }, [100, 101]],
  ['watched filter', { watchedFilter: 'watched', watched: [3, 5, 8], sort: 'newest', page: 1, limit: 10 }],
  ['unwatched filter', { watchedFilter: 'unwatched', watched: [599, 598], sort: 'newest', page: 1, limit: 3 }],
  ['unwatched first', { sort: 'unwatched', watched: [599, 598, 597], page: 1, limit: 600 }],
]

for (const [name, q, related] of cases) {
  test(`mongo pipeline ≡ JSON logic: ${name}`, () => {
    const a = viaMongo(q, related)
    const b = viaJson(q, related)
    assert.equal(a.total, b.total, 'total')
    assert.deepEqual(a.numbers, b.numbers)
  })
}

test('archived episodes are excluded by the pipeline', () => {
  assert.ok(!viaMongo({ sort: 'newest', page: 1, limit: 5 }).numbers.includes(600))
})
