import 'server-only'
import { connectDB } from '@/lib/db/connect'
import { EpisodeModel, LeaderboardModel, WatchSessionModel } from '@/models'
import { anonHash } from '@/lib/security/anon'
import { rateLimit } from '@/lib/security/rate-limit'
import { fanLevelFor } from '@/utils/fan'
import type { LeaderboardEntry } from '@/types'

/**
 * Server-side watch verification.
 * The browser only says "I'm playing episode N with video V" every ~30s. The server
 * credits at most the real time elapsed between heartbeats (capped), only for one
 * episode at a time per visitor, and never more than the episode length. Totals
 * submitted by the browser are never accepted.
 */
const MIN_GAP = 10 // seconds
const MAX_GAP = 120
const MAX_CREDIT_PER_BEAT = 45
const PLAY_COUNT_AFTER = 120 // credited seconds before a play is counted
const SERVER_COMPLETION = 0.85

export class HeartbeatError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

const today = () => new Date().toISOString().slice(0, 10)
const yesterday = () => new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)

export async function recordHeartbeat(input: { visitorId: string; episodeNumber: number; videoId: string }, ip: string) {
  await connectDB()
  const visitorHash = anonHash(input.visitorId, 'visitor')
  const ipHash = anonHash(ip, 'ip')
  const [v, i] = await Promise.all([rateLimit(`hb:v:${visitorHash}`, 4, 60), rateLimit(`hb:ip:${ipHash}`, 40, 60)])
  if (!v.ok || !i.ok) throw new HeartbeatError('Too many heartbeats', 429)

  const ep = await EpisodeModel.findOne(
    { episodeNumber: input.episodeNumber, isPublished: true },
    { duration: 1, primaryVideoId: 1, alternativeVideoIds: 1 },
  ).lean()
  if (!ep) throw new HeartbeatError('Unknown episode', 404)
  if (ep.primaryVideoId !== input.videoId && !(ep.alternativeVideoIds ?? []).includes(input.videoId)) {
    throw new HeartbeatError('Video does not belong to this episode', 422)
  }

  const now = new Date()
  const session = await WatchSessionModel.findOne({ visitorHash, episodeNumber: input.episodeNumber })
  if (!session) {
    await WatchSessionModel.create({ visitorHash, episodeNumber: input.episodeNumber, lastBeatAt: now })
    return { credited: 0 }
  }

  // Parallel playback of another episode in the last MIN_GAP*2 seconds → no credit.
  const other = await WatchSessionModel.findOne(
    { visitorHash, episodeNumber: { $ne: input.episodeNumber }, lastBeatAt: { $gt: new Date(now.getTime() - MIN_GAP * 2000) } },
    { _id: 1 },
  ).lean()

  const gap = (now.getTime() - session.lastBeatAt.getTime()) / 1000
  const cap = ep.duration ? ep.duration * 1.05 : 4 * 3600
  let credit = !other && gap >= MIN_GAP && gap <= MAX_GAP ? Math.min(gap, MAX_CREDIT_PER_BEAT) : 0
  credit = Math.max(0, Math.min(credit, cap - session.creditedSeconds))
  const before = session.creditedSeconds
  session.creditedSeconds = before + credit
  session.lastBeatAt = now

  const newlyCompleted = !session.completed && ep.duration > 0 && session.creditedSeconds >= ep.duration * SERVER_COMPLETION
  if (newlyCompleted) {
    session.completed = true
    session.completedAt = now
  }
  await session.save()
  if (before < PLAY_COUNT_AFTER && session.creditedSeconds >= PLAY_COUNT_AFTER) {
    await EpisodeModel.updateOne({ episodeNumber: input.episodeNumber }, { $inc: { platformPlays: 1 } })
  }
  if (credit > 0 || newlyCompleted) await updateBoard(visitorHash, credit, newlyCompleted ? 1 : 0)
  return { credited: Math.round(credit), completed: session.completed }
}

async function updateBoard(visitorHash: string, credit: number, completedInc: number) {
  const row =
    (await LeaderboardModel.findOne({ anonymousVisitorId: visitorHash })) ??
    new LeaderboardModel({ anonymousVisitorId: visitorHash })
  const t = today()
  if (row.lastActiveDay !== t) {
    row.currentStreak = row.lastActiveDay === yesterday() ? row.currentStreak + 1 : 1
    row.longestStreak = Math.max(row.longestStreak, row.currentStreak)
    row.lastActiveDay = t
  }
  row.totalWatchTime += credit
  row.validatedWatchCount += completedInc
  row.fanLevel = fanLevelFor(row.validatedWatchCount).level.title
  await row.save()
}

export async function setLeaderboardProfile(input: { visitorId: string; displayName: string; avatar: string }, ip: string) {
  await connectDB()
  const visitorHash = anonHash(input.visitorId, 'visitor')
  const limit = await rateLimit(`lb:profile:${anonHash(ip, 'ip')}`, 10, 3600)
  if (!limit.ok) throw new HeartbeatError('Too many profile updates', 429)
  await LeaderboardModel.updateOne(
    { anonymousVisitorId: visitorHash },
    { $set: { displayName: input.displayName, avatar: input.avatar, isListed: true } },
    { upsert: true },
  )
}

export async function getLeaderboard(visitorId?: string | null) {
  await connectDB()
  const rows = await LeaderboardModel.find(
    { isListed: true, $or: [{ validatedWatchCount: { $gt: 0 } }, { totalWatchTime: { $gt: 0 } }] },
    { anonymousVisitorId: 1, displayName: 1, avatar: 1, validatedWatchCount: 1, totalWatchTime: 1, currentStreak: 1, lastActiveDay: 1, fanLevel: 1 },
  )
    .sort({ validatedWatchCount: -1, totalWatchTime: -1 })
    .limit(50)
    .lean()
  const me = visitorId ? anonHash(visitorId, 'visitor') : null
  const streak = (r: { currentStreak: number; lastActiveDay: string }) =>
    r.lastActiveDay === today() || r.lastActiveDay === yesterday() ? r.currentStreak : 0
  const entries: LeaderboardEntry[] = rows.map((r, i) => ({
    rank: i + 1,
    displayName: r.displayName,
    avatar: r.avatar,
    validatedWatchCount: r.validatedWatchCount,
    totalWatchTime: Math.round(r.totalWatchTime),
    currentStreak: streak(r),
    fanLevel: r.fanLevel,
    isMe: me === r.anonymousVisitorId,
  }))
  let mine: LeaderboardEntry | null = entries.find((e) => e.isMe) ?? null
  if (me && !mine) {
    const r = await LeaderboardModel.findOne({ anonymousVisitorId: me }).lean()
    if (r) {
      const better = await LeaderboardModel.countDocuments({
        isListed: true,
        $or: [
          { validatedWatchCount: { $gt: r.validatedWatchCount } },
          { validatedWatchCount: r.validatedWatchCount, totalWatchTime: { $gt: r.totalWatchTime } },
        ],
      })
      mine = {
        rank: better + 1,
        displayName: r.displayName,
        avatar: r.avatar,
        validatedWatchCount: r.validatedWatchCount,
        totalWatchTime: Math.round(r.totalWatchTime),
        currentStreak: streak(r),
        fanLevel: r.fanLevel,
        isMe: true,
      }
    }
  }
  return { entries, me: mine }
}
