import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { filterEpisodes, paginate, parseEpisodeNumberQuery, recommend, sortEpisodes } from '../src/lib/data/query-logic'
import type { Episode } from '../src/types'
import { formatDuration, parseIsoDuration } from '../src/utils/format'

const eps: Episode[] = Array.from({ length: 50 }, (_, i) => ({
  episodeNumber: i + 1,
  title: i === 9 ? 'Garba Night Special' : `Episode ${i + 1}`,
  description: '',
  releaseDate: i < 25 ? `2009-01-${String((i % 28) + 1).padStart(2, '0')}` : `2010-02-${String((i % 28) + 1).padStart(2, '0')}`,
  duration: 1200 + i,
  thumbnailUrl: '',
  primaryVideoId: '',
  alternativeVideoIds: [],
  storylineId: i >= 10 && i < 15 ? 'arc' : null,
  characterIds: i === 3 ? ['bhide'] : [],
  tags: [],
  isFeatured: false,
  isPublished: i !== 49,
  platformPlays: i === 20 ? 99 : 0,
}))

test('episode number queries', () => {
  assert.equal(parseEpisodeNumberQuery('123'), 123)
  assert.equal(parseEpisodeNumberQuery('Ep 45'), 45)
  assert.equal(parseEpisodeNumberQuery('episode #7'), 7)
  assert.equal(parseEpisodeNumberQuery('garba'), null)
})

test('filters: search, year, storyline, character, watched status, unpublished hidden', () => {
  assert.equal(filterEpisodes(eps, {}).length, 49)
  assert.deepEqual(filterEpisodes(eps, { q: 'garba' }).map((e) => e.episodeNumber), [10])
  assert.deepEqual(filterEpisodes(eps, { q: '12' }).map((e) => e.episodeNumber), [12])
  assert.equal(filterEpisodes(eps, { year: 2010 }).length, 24)
  assert.equal(filterEpisodes(eps, { storyline: 'arc' }).length, 5)
  assert.deepEqual(filterEpisodes(eps, { character: 'bhide' }).map((e) => e.episodeNumber), [4])
  assert.equal(filterEpisodes(eps, { watchedFilter: 'watched', watched: [1, 2, 3] }).length, 3)
  assert.equal(filterEpisodes(eps, { watchedFilter: 'unwatched', watched: [1, 2, 3] }).length, 46)
})

test('sorting modes', () => {
  const list = filterEpisodes(eps, {})
  assert.equal(sortEpisodes(list, { sort: 'newest' })[0].episodeNumber, 49)
  assert.equal(sortEpisodes(list, { sort: 'oldest' })[0].episodeNumber, 1)
  assert.equal(sortEpisodes(list, { sort: 'longest' })[0].episodeNumber, 49)
  assert.equal(sortEpisodes(list, { sort: 'most-watched' })[0].episodeNumber, 21)
  const unw = sortEpisodes(list, { sort: 'unwatched', watched: [49, 48] })
  assert.ok(![48, 49].includes(unw[0].episodeNumber))
  assert.deepEqual(unw.slice(-2).map((e) => e.episodeNumber), [49, 48])
})

test('seeded shuffle is a stable permutation across pages', () => {
  const list = filterEpisodes(eps, {})
  const a = sortEpisodes(list, { sort: 'shuffle', seed: 42 }).map((e) => e.episodeNumber)
  const b = sortEpisodes(list, { sort: 'shuffle', seed: 42 }).map((e) => e.episodeNumber)
  const c = sortEpisodes(list, { sort: 'shuffle', seed: 7 }).map((e) => e.episodeNumber)
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
  assert.equal(new Set(a).size, list.length)
  const p1 = paginate(a, 1, 20).items
  const p2 = paginate(a, 2, 20).items
  assert.equal(new Set([...p1, ...p2]).size, 40)
})

test('pagination clamps out-of-range pages', () => {
  const p = paginate([1, 2, 3], 99, 2)
  assert.equal(p.page, 2)
  assert.deepEqual(p.items, [3])
})

test('recommendations prefer the next unwatched episode', () => {
  const rec = recommend(eps, [5, 4], 5).map((e) => e.episodeNumber)
  assert.equal(rec[0], 6)
  assert.ok(!rec.includes(5) && !rec.includes(4))
})

test('duration helpers', () => {
  assert.equal(parseIsoDuration('PT1H2M3S'), 3723)
  assert.equal(formatDuration(1470), '24:30')
  assert.equal(formatDuration(3723), '1:02:03')
})

test('public website code never imports the YouTube Data API client', () => {
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name)
      if (f.isDirectory()) walk(p)
      else if (/\.(tsx?|jsx?)$/.test(f.name)) {
        const src = fs.readFileSync(p, 'utf8')
        if (/lib\/youtube\/(client|quota|normalize)|googleapis\.com\/youtube|YOUTUBE_API_KEY/.test(src)) offenders.push(p)
      }
    }
  }
  for (const d of ['src/app', 'src/components', 'src/hooks', 'src/services', 'src/lib/data', 'src/lib/storage']) {
    if (fs.existsSync(d)) walk(d)
  }
  assert.deepEqual(offenders, [])
})

test('episode-number range filter (from / to are inclusive)', () => {
  const inRange = filterEpisodes(eps, { from: 11, to: 20 })
  assert.ok(inRange.length > 0)
  assert.ok(inRange.every((e) => e.episodeNumber >= 11 && e.episodeNumber <= 20))
  assert.equal(filterEpisodes(eps, { from: 100000 }).length, 0)
})
