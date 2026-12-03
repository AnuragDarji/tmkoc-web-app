/** Fan levels and avatar catalogue — shared by profile, certificate, leaderboard and comments. */

import abdul from '../../avatars/abdul.png'
import anjali from '../../avatars/anjali.png'
import asitmodi from '../../avatars/asitmodi.png'
import babita from '../../avatars/babita.png'
import bagha from '../../avatars/bagha.png'
import baka from '../../avatars/baka.png'
import bansari from '../../avatars/bansari.png'
import bawri from '../../avatars/bawri.png'
import bhide from '../../avatars/bhide.png'
import chalupandey from '../../avatars/chalupandey.png'
import champaklal from '../../avatars/champaklal.png'
import daya from '../../avatars/daya.png'
import gafur from '../../avatars/gafur.png'
import gogi from '../../avatars/gogi.png'
import goli from '../../avatars/goli.png'
import hathi from '../../avatars/hathi.png'
import iyer from '../../avatars/iyer.png'
import jaldevta from '../../avatars/jaldevta.png'
import jethalal from '../../avatars/jethalal.png'
import komal from '../../avatars/komal.png'
import madhavi from '../../avatars/madhavi.png'
import magan from '../../avatars/magan.png'
import mehta from '../../avatars/mehta.png'
import mohanlal from '../../avatars/mohanlal.png'
import mrdiwan from '../../avatars/mrdiwan.png'
import nattukaka from '../../avatars/nattukaka.png'
import pinku from '../../avatars/pinku.png'
import popatlal from '../../avatars/popatlal.png'
import ratan from '../../avatars/ratan.png'
import rita from '../../avatars/rita.png'
import roopa from '../../avatars/roopa.png'
import roshan from '../../avatars/roshan.png'
import sodhi from '../../avatars/sodhi.png'
import sonu from '../../avatars/sonu.png'
import sundar from '../../avatars/sundar.png'
import tapu from '../../avatars/tapu.png'
import veer from '../../avatars/veer.png'

export interface FanLevel {
  id: string
  title: string
  min: number
}

/** Levels are reached by number of completed episodes. */
export const FAN_LEVELS: FanLevel[] = [
  { id: 'visitor', title: 'Gokuldham Visitor', min: 0 },
  { id: 'neighbour', title: 'Friendly Neighbour', min: 5 },
  { id: 'resident', title: 'Society Resident', min: 25 },
  { id: 'tapu-sena', title: 'Tapu Sena Recruit', min: 75 },
  { id: 'committee', title: 'Committee Member', min: 200 },
  { id: 'secretary', title: 'Honorary Secretary', min: 500 },
  { id: 'legend', title: 'Gokuldham Legend', min: 1000 },
  { id: 'immortal', title: 'Ooltah Chashmah Immortal', min: 2500 },
]

export function fanLevelFor(completed: number): { level: FanLevel; next: FanLevel | null; progress: number } {
  let idx = 0
  for (let i = 0; i < FAN_LEVELS.length; i++) if (completed >= FAN_LEVELS[i].min) idx = i
  const level = FAN_LEVELS[idx]
  const next = FAN_LEVELS[idx + 1] ?? null
  const progress = next ? (completed - level.min) / (next.min - level.min) : 1
  return { level, next, progress: Math.max(0, Math.min(1, progress)) }
}

export interface AvatarOption {
  id: string
  label: string
  /** Bundled image URL (from the root /avatars folder). */
  src: string
}

const av = (id: string, label: string, img: { src: string }): AvatarOption => ({ id, label, src: img.src })

export const AVATARS: AvatarOption[] = [
  av('jethalal', 'Jethalal', jethalal),
  av('daya', 'Daya', daya),
  av('champaklal', 'Champaklal', champaklal),
  av('mehta', 'Taarak Mehta', mehta),
  av('anjali', 'Anjali', anjali),
  av('tapu', 'Tapu', tapu),
  av('babita', 'Babita', babita),
  av('iyer', 'Iyer', iyer),
  av('bhide', 'Bhide', bhide),
  av('madhavi', 'Madhavi', madhavi),
  av('sodhi', 'Sodhi', sodhi),
  av('roshan', 'Roshan', roshan),
  av('popatlal', 'Popatlal', popatlal),
  av('hathi', 'Dr. Hathi', hathi),
  av('komal', 'Komal', komal),
  av('abdul', 'Abdul', abdul),
  av('bagha', 'Bagha', bagha),
  av('baka', 'Baka', baka),
  av('bansari', 'Bansari', bansari),
  av('bawri', 'Bawri', bawri),
  av('chalupandey', 'Chalu Pandey', chalupandey),
  av('gafur', 'Gafur', gafur),
  av('gogi', 'Gogi', gogi),
  av('goli', 'Goli', goli),
  av('jaldevta', 'Jaldevta', jaldevta),
  av('magan', 'Magan', magan),
  av('mohanlal', 'Mohanlal', mohanlal),
  av('mrdiwan', 'Mr. Diwan', mrdiwan),
  av('nattukaka', 'Nattu Kaka', nattukaka),
  av('pinku', 'Pinku', pinku),
  av('ratan', 'Ratan', ratan),
  av('rita', 'Rita', rita),
  av('roopa', 'Roopa', roopa),
  av('sonu', 'Sonu', sonu),
  av('sundar', 'Sundar', sundar),
  av('veer', 'Veer', veer),
  av('asitmodi', 'Asit Modi', asitmodi),
]

export const DEFAULT_AVATAR = 'jethalal'

/** Old monogram ids already saved in users' LocalStorage → new image ids. */
const LEGACY_IDS: Record<string, string> = {
  jetha: 'jethalal',
  bapuji: 'champaklal',
  taarak: 'mehta',
  'tapu-sena': 'tapu',
  gokuldham: 'jethalal',
}

export function getAvatar(id: string | undefined | null): AvatarOption {
  const key = id ? (LEGACY_IDS[id] ?? id) : DEFAULT_AVATAR
  return AVATARS.find((a) => a.id === key) ?? AVATARS[0]
}

/** Maps character slugs (from data/characters.json) to avatar ids in AVATARS. */
const CHARACTER_AVATAR_IDS: Record<string, string> = {
  'jethalal-gada': 'jethalal',
  'daya-gada': 'daya',
  'champaklal-gada': 'champaklal',
  'tapu-gada': 'tapu',
  'taarak-mehta': 'mehta',
  'anjali-mehta': 'anjali',
  'atmaram-bhide': 'bhide',
  'madhavi-bhide': 'madhavi',
  'sonu-bhide': 'sonu',
  'popatlal-pandey': 'popatlal',
  'hansraj-hathi': 'hathi',
  'komal-hathi': 'komal',
  'goli-hathi': 'goli',
  'roshan-sodhi': 'sodhi',
  'roshan-kaur-sodhi': 'roshan',
  'gogi-sodhi': 'gogi',
  'krishnan-iyer': 'iyer',
  'babita-iyer': 'babita',
  abdul: 'abdul',
  'nattu-kaka': 'nattukaka',
  bagha: 'bagha',
  bawri: 'bawri',
  pinku: 'pinku',
  sundar: 'sundar',
  'chalu-pandey': 'chalupandey',
  'rita-reporter': 'rita',
  'mohanlal-matka-king': 'mohanlal',
  magan: 'magan',
  baka: 'baka',
  'gafur-ghisela': 'gafur',
  jaldevta: 'jaldevta',
  bansari: 'bansari',
  'mr-diwan': 'mrdiwan',
  ratan: 'ratan',
  roopa: 'roopa',
  veer: 'veer',
  'asit-modi': 'asitmodi',
}

/** Resolves a character's bundled avatar image (from /avatars), or null if none exists. */
export function getCharacterAvatar(slug: string, aliases: string[] = []): AvatarOption | null {
  const bySlug = CHARACTER_AVATAR_IDS[slug] ?? slug.replace(/-/g, '')
  const direct = AVATARS.find((a) => a.id === bySlug || a.id === slug)
  if (direct) return direct
  for (const alias of aliases) {
    const clean = alias.toLowerCase().replace(/[^a-z0-9]/g, '')
    const hit = AVATARS.find((a) => a.id === clean)
    if (hit) return hit
  }
  return null
}