import type { MetadataRoute } from 'next'
import { siteConfig } from '@/config/site'
import { getStats, listCharacters, listEpisodes, listStorylines } from '@/services/catalog'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url
  const [stats, storylines, characters] = await Promise.all([getStats(), listStorylines(), listCharacters()])
  const statics = ['', '/episodes', '/storylines', '/characters', '/leaderboard', '/about'].map((p) => ({ url: `${base}${p}`, changeFrequency: 'daily' as const, priority: p ? 0.7 : 1 }))
  // Paged, projected, cached reads keep memory flat for very large catalogues.
  const episodes: MetadataRoute.Sitemap = []
  for (let page = 1; page <= Math.ceil(stats.totalEpisodes / 60) && page <= 200; page++) {
    const res = await listEpisodes({ sort: 'newest', page, limit: 60 })
    for (const e of res.items) episodes.push({ url: `${base}/episode/${e.episodeNumber}`, lastModified: e.releaseDate, changeFrequency: 'monthly', priority: 0.6 })
  }
  return [
    ...statics,
    ...storylines.map((s) => ({ url: `${base}/storyline/${s.slug}`, changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...characters.map((c) => ({ url: `${base}/character/${c.slug}`, changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...episodes,
  ]
}
