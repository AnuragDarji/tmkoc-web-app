import 'server-only'
import { RateLimitModel } from '@/models'

/**
 * Fixed-window rate limiter backed by MongoDB (works across serverless instances;
 * counters expire through a TTL index). Call after connectDB().
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000))
  const id = `${key}:${windowSeconds}:${bucket}`
  const doc = await RateLimitModel.findOneAndUpdate(
    { key: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowSeconds * 1000 + 60_000) } },
    { upsert: true, new: true, lean: true },
  )
  const count = doc?.count ?? 1
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfter: (bucket + 1) * windowSeconds - Math.floor(Date.now() / 1000) }
}
