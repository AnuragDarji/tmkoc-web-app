import { NextResponse } from 'next/server'
import { listCharacters, listEpisodes, listStorylines } from '@/services/catalog'
import { PUBLIC_CACHE } from '@/lib/http'
import { errorResponse } from '@/lib/api-errors'
import { parseEpisodeNumberQuery } from '@/lib/data/query-logic'

export const maxDuration = 15

/** GET /api/search?q= — instant suggestions from stored records (cached shared data). */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80)
  if (q.length < 1) return NextResponse.json({ episodes: [], storylines: [], characters: [], total: 0 }, { headers: PUBLIC_CACHE })
  const needle = q.toLowerCase()
  const isNumber = parseEpisodeNumberQuery(q) !== null
  try {
    const [episodes, storylines, characters] = await Promise.all([
      listEpisodes({ q, sort: isNumber ? 'oldest' : 'newest', limit: 6, page: 1 }),
      isNumber ? Promise.resolve([]) : listStorylines(),
      isNumber ? Promise.resolve([]) : listCharacters(),
    ])
    return NextResponse.json(
      {
        episodes: episodes.items.map((e) => ({
          episodeNumber: e.episodeNumber,
          title: e.title,
          releaseDate: e.releaseDate,
          thumbnailUrl: e.thumbnailUrl,
          primaryVideoId: e.primaryVideoId,
        })),
        storylines: storylines
          .filter((s) => s.title.toLowerCase().includes(needle))
          .slice(0, 3)
          .map((s) => ({ slug: s.slug, title: s.title, episodeCount: s.episodeCount })),
        characters: characters
          .filter((c) => c.name.toLowerCase().includes(needle) || c.aliases.some((a) => a.includes(needle)))
          .slice(0, 3)
          .map((c) => ({ slug: c.slug, name: c.name })),
        total: episodes.total,
      },
      { headers: PUBLIC_CACHE },
    )
  } catch (err) {
    return errorResponse(err, 'GET /api/search')
  }
}
