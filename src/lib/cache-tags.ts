/** Cache tags shared by the data cache, the revalidation endpoint and management scripts. */
export const TAGS = {
  catalog: 'catalog',
  episodes: 'episodes',
  episode: (n: number) => `episode:${n}`,
  storylines: 'storylines',
  storyline: (slug: string) => `storyline:${slug}`,
  characters: 'characters',
  stats: 'stats',
  popularity: 'popularity',
} as const

/** Tags the revalidation endpoint accepts. */
export const TAG_PATTERN = /^(catalog|episodes|storylines|characters|stats|popularity|episode:\d{1,6}|storyline:[a-z0-9-]{1,100})$/
