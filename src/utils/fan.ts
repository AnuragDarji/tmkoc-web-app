/** Fan levels and avatar catalogue — shared by profile, certificate, leaderboard and comments. */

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
  /** Monogram drawn in the avatar disc. */
  monogram: string
  /** Short motif line used on the certificate. */
  motif: string
}

/**
 * Character-INSPIRED avatars: original monogram designs (no likenesses, photos
 * or official artwork) — e.g. the "J" disc nods to Jethalal without depicting him.
 */
export const AVATARS: AvatarOption[] = [
  { id: 'jetha', label: 'The Electronics Merchant', monogram: 'J', motif: 'Gada Electronics loyalist' },
  { id: 'daya', label: 'The Garba Queen', monogram: 'D', motif: 'Garba all night' },
  { id: 'bapuji', label: 'The Wise Elder', monogram: 'C', motif: 'Respect your elders' },
  { id: 'taarak', label: 'The Writer', monogram: 'T', motif: 'Ink, wit & wisdom' },
  { id: 'bhide', label: 'The Secretary', monogram: 'B', motif: 'Ekmev secretary' },
  { id: 'popatlal', label: 'The Reporter', monogram: 'P', motif: 'Breaking news, always' },
  { id: 'iyer', label: 'The Scientist', monogram: 'I', motif: 'Science before gossip' },
  { id: 'sodhi', label: 'The Big-Hearted', monogram: 'S', motif: 'Party sharty' },
  { id: 'hathi', label: 'The Doctor', monogram: 'H', motif: 'Sahi baat hai' },
  { id: 'tapu-sena', label: 'The Tapu Sena', monogram: 'TS', motif: 'Mischief managed' },
  { id: 'abdul', label: 'The Shopkeeper', monogram: 'A', motif: 'Open late for friends' },
  { id: 'gokuldham', label: 'The Society', monogram: 'G', motif: 'One society, one family' },
]

export const DEFAULT_AVATAR = 'gokuldham'

export function getAvatar(id: string | undefined | null): AvatarOption {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[AVATARS.length - 1]
}
