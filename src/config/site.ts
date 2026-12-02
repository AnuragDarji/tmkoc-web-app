/** Public, client-safe configuration. */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_SITE_NAME || 'Gokuldham Noir',
  shortName: 'Gokuldham Noir',
  tagline: 'A private cinema for every Taarak Mehta Ka Ooltah Chashmah episode',
  description:
    'Discover, binge and track Taarak Mehta Ka Ooltah Chashmah episodes in a cinematic Luxury Noir collection. Official YouTube playback, storylines, watch history and fan stats — no sign-up required.',
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  showPremiere: '2008-07-28',
  commentsEnabled: process.env.NEXT_PUBLIC_COMMENTS_ENABLED !== 'false',
  leaderboardEnabled: process.env.NEXT_PUBLIC_LEADERBOARD_ENABLED !== 'false',
  completionThreshold: clamp(Number(process.env.NEXT_PUBLIC_COMPLETION_THRESHOLD) || 0.9, 0.5, 0.99),
  pageSize: 24,
} as const

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n))
}

export const navLeft = [
  { href: '/', label: 'Discover' },
  { href: '/episodes', label: 'All Episodes' },
  { href: '/storylines', label: 'Storylines' },
  { href: '/characters', label: 'Characters' },
] as const

export const navRight = [
  { href: '/watchlist', label: 'Watchlist' },
  { href: '/history', label: 'Watch History' },
  { href: '/profile', label: 'Fan Profile' },
] as const
