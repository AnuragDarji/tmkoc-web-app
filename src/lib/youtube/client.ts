/**
 * Centralised YouTube Data API v3 client — used ONLY by server-side sync scripts.
 * The public website never imports this module and never calls the Data API.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { QuotaExceededError, type QuotaTracker } from './quota'

if (typeof window !== 'undefined') {
  throw new Error('The YouTube Data API client must never run in the browser.')
}

export interface TransportResponse {
  status: number
  body: unknown
}
export type Transport = (url: string) => Promise<TransportResponse>

export const fetchTransport: Transport = async (url) => {
  const res = await fetch(url, { headers: { Accept: 'application/json' } })
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    body = null
  }
  return { status: res.status, body }
}

export class YouTubeApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string,
  ) {
    super(message)
    this.name = 'YouTubeApiError'
  }
}

export interface YouTubeVideo {
  id: string
  snippet?: {
    publishedAt?: string
    channelId?: string
    title?: string
    description?: string
    thumbnails?: Record<string, { url: string; width?: number; height?: number }>
  }
  contentDetails?: { duration?: string }
  statistics?: { viewCount?: string }
  status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string }
}

export interface PlaylistItem {
  snippet?: { publishedAt?: string; title?: string; resourceId?: { videoId?: string } }
  contentDetails?: { videoId?: string; videoPublishedAt?: string }
}

export interface ClientOptions {
  apiKey: string
  quota: QuotaTracker
  transport?: Transport
  /** Directory for cached GET responses; omit to disable disk caching. */
  cacheDir?: string
  cacheTtlMinutes?: number
  maxRetries?: number
  baseDelayMs?: number
  log?: (msg: string) => void
}

const API = 'https://www.googleapis.com/youtube/v3'
const QUOTA_REASONS = new Set(['quotaExceeded', 'dailyLimitExceeded', 'dailyLimitExceededUnreg'])
const TRANSIENT_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'backendError', 'internalError'])

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class YouTubeClient {
  private readonly memo = new Map<string, unknown>()
  readonly stats = { network: 0, cacheHits: 0, retries: 0 }

  constructor(private readonly opts: ClientOptions) {
    if (!opts.apiKey) throw new Error('YOUTUBE_API_KEY is required for synchronisation.')
  }

  private cachePath(key: string) {
    if (!this.opts.cacheDir) return null
    return path.join(this.opts.cacheDir, crypto.createHash('sha1').update(key).digest('hex') + '.json')
  }

  private readCache(key: string): unknown | undefined {
    if (this.memo.has(key)) return this.memo.get(key)
    const p = this.cachePath(key)
    if (!p || !fs.existsSync(p)) return undefined
    try {
      const { at, body } = JSON.parse(fs.readFileSync(p, 'utf8')) as { at: number; body: unknown }
      if (Date.now() - at > (this.opts.cacheTtlMinutes ?? 60) * 60_000) return undefined
      return body
    } catch {
      return undefined
    }
  }

  private writeCache(key: string, body: unknown) {
    this.memo.set(key, body)
    const p = this.cachePath(key)
    if (!p) return
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, JSON.stringify({ at: Date.now(), body }))
  }

  /** Single choke-point for every Data API call: quota check → cache → fetch → retry policy. */
  async request<T>(operation: string, endpoint: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams(params)
    const cacheKey = `${endpoint}?${query.toString()}` // API key intentionally excluded
    const cached = this.readCache(cacheKey)
    if (cached !== undefined) {
      this.stats.cacheHits++
      return cached as T
    }
    query.set('key', this.opts.apiKey)
    const url = `${API}/${endpoint}?${query.toString()}`
    const maxRetries = this.opts.maxRetries ?? 4
    for (let attempt = 0; ; attempt++) {
      this.opts.quota.assertCanSpend(operation)
      let res: TransportResponse
      try {
        this.stats.network++
        res = await (this.opts.transport ?? fetchTransport)(url)
        this.opts.quota.record(operation)
      } catch (err) {
        if (attempt >= maxRetries) throw new YouTubeApiError(`Network error: ${(err as Error).message}`, 0, 'network')
        await this.backoff(attempt, operation, 'network error')
        continue
      }
      if (res.status >= 200 && res.status < 300) {
        this.writeCache(cacheKey, res.body)
        return res.body as T
      }
      const err = (res.body as { error?: { message?: string; errors?: { reason?: string }[] } })?.error
      const reason = err?.errors?.[0]?.reason ?? `http_${res.status}`
      const message = err?.message ?? `HTTP ${res.status}`
      if (res.status === 403 && QUOTA_REASONS.has(reason)) {
        // Never retry quota errors: they only reset at midnight Pacific.
        this.opts.quota.markExhausted()
        throw new QuotaExceededError(`YouTube API quota exhausted (${reason}): ${message}`, 'api')
      }
      const transient = res.status >= 500 || res.status === 429 || TRANSIENT_REASONS.has(reason)
      if (!transient || attempt >= maxRetries) throw new YouTubeApiError(`${operation} failed: ${message}`, res.status, reason)
      await this.backoff(attempt, operation, reason)
    }
  }

  private async backoff(attempt: number, operation: string, why: string) {
    this.stats.retries++
    const delay = (this.opts.baseDelayMs ?? 500) * 2 ** attempt + Math.floor(Math.random() * 250)
    this.opts.log?.(`  ↻ ${operation} ${why}; retrying in ${delay}ms (attempt ${attempt + 1})`)
    await sleep(delay)
  }

  /** channels.list (1 unit) → uploads playlist ID. */
  async getUploadsPlaylistId(channelId: string): Promise<string> {
    const body = await this.request<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(
      'channels.list',
      'channels',
      { part: 'contentDetails', id: channelId, maxResults: '1' },
    )
    const uploads = body.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
    if (!uploads) throw new YouTubeApiError(`Channel ${channelId} not found or has no uploads playlist`, 404, 'notFound')
    return uploads
  }

  /** playlistItems.list (1 unit per 50 items). Newest uploads come first. */
  async listPlaylistPage(playlistId: string, pageToken?: string) {
    return this.request<{ items?: PlaylistItem[]; nextPageToken?: string }>('playlistItems.list', 'playlistItems', {
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '50',
      ...(pageToken ? { pageToken } : {}),
    })
  }

  /** videos.list in batches of 50 IDs (1 unit per batch, parts don't change cost). */
  async getVideos(ids: string[]): Promise<YouTubeVideo[]> {
    const out: YouTubeVideo[] = []
    const unique = [...new Set(ids)]
    for (let i = 0; i < unique.length; i += 50) {
      const batch = unique.slice(i, i + 50)
      const body = await this.request<{ items?: YouTubeVideo[] }>('videos.list', 'videos', {
        part: 'snippet,contentDetails,statistics,status',
        id: batch.join(','),
        maxResults: '50',
      })
      out.push(...(body.items ?? []))
    }
    return out
  }
}
