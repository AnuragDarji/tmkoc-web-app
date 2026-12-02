import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Transport } from '../src/lib/youtube/client'

export function tmpDataDir(seed?: { episodes?: unknown[]; storylines?: unknown[]; characters?: unknown[] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tmkoc-test-'))
  fs.writeFileSync(path.join(dir, 'episodes.json'), JSON.stringify(seed?.episodes ?? []))
  fs.writeFileSync(path.join(dir, 'storylines.json'), JSON.stringify(seed?.storylines ?? []))
  fs.writeFileSync(path.join(dir, 'characters.json'), JSON.stringify(seed?.characters ?? []))
  return dir
}

export interface FakeVideo {
  id: string
  title: string
  publishedAt: string
  duration?: string
  views?: number
  embeddable?: boolean
  channelId?: string
}

/** Minimal fake of the three Data API endpoints we use. Records every call. */
export function fakeYouTube(videosByChannel: Record<string, FakeVideo[]>, opts: { failWith?: (url: string, n: number) => { status: number; body: unknown } | null } = {}) {
  const calls: string[] = []
  const all = new Map<string, FakeVideo>()
  for (const [ch, vids] of Object.entries(videosByChannel)) for (const v of vids) all.set(v.id, { ...v, channelId: ch })
  const transport: Transport = async (url) => {
    calls.push(url)
    const fail = opts.failWith?.(url, calls.length)
    if (fail) return fail
    const u = new URL(url)
    const ep = u.pathname.split('/').pop()
    if (ep === 'channels') {
      const id = u.searchParams.get('id') as string
      return { status: 200, body: { items: [{ contentDetails: { relatedPlaylists: { uploads: `UU_${id}` } } }] } }
    }
    if (ep === 'playlistItems') {
      const ch = (u.searchParams.get('playlistId') as string).replace(/^UU_/, '')
      const vids = [...(videosByChannel[ch] ?? [])].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      const start = Number(u.searchParams.get('pageToken') ?? 0)
      const page = vids.slice(start, start + 50)
      return {
        status: 200,
        body: {
          items: page.map((v) => ({
            snippet: { title: v.title, publishedAt: v.publishedAt, resourceId: { videoId: v.id } },
            contentDetails: { videoId: v.id, videoPublishedAt: v.publishedAt },
          })),
          nextPageToken: start + 50 < vids.length ? String(start + 50) : undefined,
        },
      }
    }
    if (ep === 'videos') {
      const ids = (u.searchParams.get('id') as string).split(',')
      return {
        status: 200,
        body: {
          items: ids
            .map((id) => all.get(id))
            .filter(Boolean)
            .map((v) => ({
              id: v!.id,
              snippet: { title: v!.title, publishedAt: v!.publishedAt, channelId: v!.channelId, description: 'Desc', thumbnails: { high: { url: `https://i.ytimg.com/vi/${v!.id}/hqdefault.jpg` } } },
              contentDetails: { duration: v!.duration ?? 'PT21M30S' },
              statistics: { viewCount: String(v!.views ?? 1000) },
              status: { embeddable: v!.embeddable ?? true, privacyStatus: 'public' },
            })),
        },
      }
    }
    return { status: 404, body: { error: { message: 'unknown endpoint' } } }
  }
  return { transport, calls }
}

/** Deterministic 11-char video id */
export const vid = (n: number, prefix = 'v') => `${prefix}${String(n).padStart(10, '0')}`.slice(0, 11)
