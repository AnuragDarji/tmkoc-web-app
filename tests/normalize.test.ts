import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_EPISODE_NUMBER_REGEX, DEFAULT_TITLE_FILTER, extractEpisodeNumber, prefilterTitle } from '../src/lib/youtube/normalize'
import { buildRanges, parseRange } from '../src/lib/episode-range'

const rx = new RegExp(DEFAULT_EPISODE_NUMBER_REGEX, 'iu')
const opts = { titleFilter: new RegExp(DEFAULT_TITLE_FILTER, 'iu'), episodeNumberRegex: rx }

test('episode numbers from the title formats used on YouTube', () => {
  const cases: [string, number | null][] = [
    ['FULL EPISODE 4856 - Popatlal क्यू गुस्से से लाल हुआ Bhide Par | Taarak Mehta ka Ooltah Chasmah', 4856],
    ['SE 02 EP 583 - Tapu Aur Jethalal के बीच लगा Video Game Ka Match !', 583],
    ['Taarak Mehta Ka Ooltah Chashmah - Ep 2345 - Full Episode - 15th November, 2017', 2345],
    ['Taarak Mehta Ka Ooltah Chashmah | Ep - 1234 | Full Episode', 1234],
    ['Taarak Mehta Ka Ooltah Chashmah | EP:3001', 3001],
    ['Taarak Mehta Ka Ooltah Chashmah | Episode No. 12', 12],
    ['Taarak Mehta Ka Ooltah Chashmah | Ep. #77', 77],
    ['तारक मेहता का उल्टा चश्मा | एपिसोड 4800', 4800],
    ['Jeep 4 Ride | Deep 2 Dive', null],
  ]
  for (const [title, n] of cases) assert.equal(extractEpisodeNumber(title, rx), n, title)
})

test('prefilter rejects promos, compilations and other shows but keeps real episodes', () => {
  assert.equal(prefilterTitle('Taarak Mehta Ka Ooltah Chashmah - Ep 3500 - 15th Nov', opts), null)
  assert.equal(prefilterTitle('Taarak Mehta Ka Ooltah Chashmah | Ep 2345 - 2350', opts), 'compilation')
  assert.equal(prefilterTitle('Taarak Mehta Ka Ooltah Chashmah | Ep 4801 | Promo', opts), 'promo')
  assert.equal(prefilterTitle('Wagle Ki Duniya | Ep 400', opts), 'title-filter')
  assert.equal(prefilterTitle('Private video', opts), 'not-public')
  assert.equal(prefilterTitle('Best of Jethalal | TMKOC', opts), 'no-episode-number')
})

test('range helpers', () => {
  assert.deepEqual(parseRange('4801-4900'), { from: 4801, to: 4900 })
  assert.equal(parseRange('4900-4801'), null)
  assert.equal(parseRange('abc'), null)
  const r = buildRanges(4885)
  assert.equal(r.length, 49)
  assert.equal(r[0].value, '4801-4900')
  assert.equal(r[1].value, '4701-4800')
  assert.equal(r.at(-1)!.value, '1-100')
})

test('display titles drop episode prefixes and the show name', async () => {
  const { displayTitle } = await import('../src/lib/youtube/normalize')
  assert.equal(displayTitle('FULL EPISODE 4801 - Chor Ka Pata Chalte Hi Bhide Hua Shock ! | Taarak Mehta ka Ooltah Chasmah'), 'Chor Ka Pata Chalte Hi Bhide Hua Shock !')
  assert.equal(displayTitle('SE 01 EP 01 - Tapu Ke Khilaf Court Pochche Iyer Aur Babita?'), 'Tapu Ke Khilaf Court Pochche Iyer Aur Babita?')
  assert.equal(displayTitle("Jethalal's Big Day | Taarak Mehta Ka Ooltah Chashmah | Full Episode 5"), "Jethalal's Big Day")
  assert.equal(displayTitle('Bhide’s Important Meeting'), 'Bhide’s Important Meeting')
})
