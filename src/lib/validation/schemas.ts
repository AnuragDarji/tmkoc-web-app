import { z } from 'zod'

const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'YouTube video IDs are 11 characters')
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase-kebab-case slug')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'ISO date (YYYY-MM-DD)')

/** Canonical episode record (used for JSON datasets, imports and admin edits). */
export const episodeSchema = z.object({
  episodeNumber: z.coerce.number().int().positive().max(99999),
  title: z.string().trim().min(1).max(300),
  description: z.string().max(5000).default(''),
  releaseDate: isoDate.transform((d) => d.slice(0, 10)),
  duration: z.coerce.number().int().min(0).max(6 * 3600).default(0),
  thumbnailUrl: z.union([z.literal(''), z.string().url()]).default(''),
  primaryVideoId: z.union([z.literal(''), videoId]).default(''),
  alternativeVideoIds: z.array(videoId).max(10).default([]),
  storylineId: slug.nullable().default(null),
  characterIds: z.array(slug).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  isFeatured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  youtubeViewCount: z.number().int().min(0).optional(),
  platformPlays: z.number().int().min(0).optional(),
  source: z.enum(['youtube', 'manual', 'import', 'demo']).optional(),
  syncedAt: z.string().nullable().optional(),
})
export type EpisodeInput = z.input<typeof episodeSchema>

export const storylineSchema = z
  .object({
    slug,
    title: z.string().trim().min(1).max(200),
    description: z.string().max(3000).default(''),
    coverImage: z.union([z.literal(''), z.string().url()]).default(''),
    startEpisode: z.coerce.number().int().positive(),
    endEpisode: z.coerce.number().int().positive(),
    episodeIds: z.array(z.number().int().positive()).default([]),
    characterIds: z.array(slug).default([]),
    category: z.string().max(80).optional(),
  })
  .refine((s) => s.endEpisode >= s.startEpisode, { message: 'endEpisode must be ≥ startEpisode' })

export const characterSchema = z.object({
  slug,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).default(''),
  imageUrl: z.union([z.literal(''), z.string().url()]).default(''),
  aliases: z.array(z.string().trim().toLowerCase().min(2)).default([]),
  relatedEpisodeIds: z.array(z.number().int().positive()).default([]),
})

/** Episode discovery query (POST body). */
export const episodeQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  storyline: slug.optional(),
  character: slug.optional(),
  from: z.coerce.number().int().min(1).max(99999).optional(),
  to: z.coerce.number().int().min(1).max(99999).optional(),
  sort: z.enum(['newest', 'oldest', 'unwatched', 'most-watched', 'longest', 'shuffle']).default('newest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  watchedFilter: z.enum(['all', 'watched', 'unwatched']).default('all'),
  watched: z.array(z.number().int().positive()).max(20000).default([]),
  seed: z.coerce.number().int().min(0).max(2 ** 31).optional(),
})

export const anonId = z.string().regex(/^[A-Za-z0-9_-]{16,128}$/, 'invalid anonymous id')

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'At least 2 characters')
  .max(32, 'At most 32 characters')
  .regex(/^[\p{L}\p{N} ._'-]+$/u, 'Letters, numbers, spaces and . _ \' - only')

export const avatarIdSchema = z.string().regex(/^[a-z0-9-]{2,32}$/)

export const commentCreateSchema = z.object({
  episodeId: z.number().int().positive(),
  displayName: displayNameSchema,
  avatar: avatarIdSchema,
  comment: z.string().trim().min(2, 'Too short').max(1000, 'Max 1000 characters'),
  /** Honeypot: must stay empty. */
  website: z.string().max(0).optional().default(''),
})

export const commentEditSchema = z.object({
  comment: z.string().trim().min(2).max(1000),
})

export const heartbeatSchema = z.object({
  visitorId: anonId,
  episodeNumber: z.number().int().positive(),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  /** Position reported by the player — informational only, never trusted for credit. */
  position: z.number().min(0).max(6 * 3600),
})

export const leaderboardProfileSchema = z.object({
  visitorId: anonId,
  displayName: displayNameSchema,
  avatar: avatarIdSchema,
})
