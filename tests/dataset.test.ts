import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeEpisodes, parseCsv, toCsv, validateEpisodes } from '../scripts/lib/dataset'
import type { Episode } from '../src/types'

test('CSV parser handles quotes, commas, escaped quotes and CRLF', () => {
  const rows = parseCsv('episodeNumber,title,description\r\n1,"Hello, world","He said ""hi"""\r\n2,Plain,\r\n')
  assert.equal(rows.length, 2)
  assert.equal(rows[0].title, 'Hello, world')
  assert.equal(rows[0].description, 'He said "hi"')
  assert.equal(rows[1].description, '')
})

test('CSV round-trip keeps arrays', () => {
  const csv = toCsv([{ episodeNumber: 1, alternativeVideoIds: ['aaaaaaaaaaa', 'bbbbbbbbbbb'] }], ['episodeNumber', 'alternativeVideoIds'])
  const [row] = parseCsv(csv)
  const { valid } = validateEpisodes([{ ...row, title: 'x', releaseDate: '2020-01-01' }])
  assert.deepEqual(valid[0].alternativeVideoIds, ['aaaaaaaaaaa', 'bbbbbbbbbbb'])
})

test('validation reports invalid rows, duplicate numbers and duplicate video IDs', () => {
  const r = validateEpisodes([
    { episodeNumber: 1, title: 'A', releaseDate: '2020-01-01', primaryVideoId: 'aaaaaaaaaaa' },
    { episodeNumber: 1, title: 'A again', releaseDate: '2020-01-01' },
    { episodeNumber: 2, title: 'B', releaseDate: '2020-01-02', primaryVideoId: 'aaaaaaaaaaa' },
    { episodeNumber: -4, title: '', releaseDate: 'yesterday' },
    { episodeNumber: 5, title: 'Bad id', releaseDate: '2020-01-02', primaryVideoId: 'short' },
  ])
  assert.equal(r.valid.length, 3)
  assert.equal(r.invalid.length, 2)
  assert.deepEqual(r.duplicateNumbers, [{ episodeNumber: 1, indexes: [0, 1] }])
  assert.deepEqual(r.duplicateVideoIds, [{ videoId: 'aaaaaaaaaaa', episodeNumbers: [1, 2] }])
})

test('accepts the lightweight sync format (youtubeVideoId, publishedAt, ISO duration)', () => {
  const { valid } = validateEpisodes([
    { episodeNumber: 1, title: 'T', description: 'D', youtubeVideoId: 'VIDEO_ID_01', publishedAt: '2020-01-01T10:00:00Z', duration: 'PT24M30S', storylineId: null },
  ])
  assert.equal(valid[0].primaryVideoId, 'VIDEO_ID_01')
  assert.equal(valid[0].releaseDate, '2020-01-01')
  assert.equal(valid[0].duration, 1470)
  assert.equal(valid[0].thumbnailUrl, 'https://i.ytimg.com/vi/VIDEO_ID_01/hqdefault.jpg')
})

test('merge modes: upsert, skip-existing, replace', () => {
  const ep = (n: number, title = `E${n}`) => ({ episodeNumber: n, title }) as Episode
  const existing = [ep(1), ep(2)]
  const up = mergeEpisodes(existing, [ep(2, 'changed'), ep(3)], 'upsert')
  assert.deepEqual([up.added, up.updated], [[3], [2]])
  const skip = mergeEpisodes(existing, [ep(2, 'changed'), ep(3)], 'skip-existing')
  assert.deepEqual([skip.added, skip.skipped], [[3], [2]])
  const rep = mergeEpisodes(existing, [ep(9)], 'replace')
  assert.deepEqual(rep.list.map((e) => e.episodeNumber), [9])
})
