/** Shared domain types used by server, client and scripts. */

export interface Episode {
  episodeNumber: number
  title: string
  description: string
  /** ISO date (YYYY-MM-DD) */
  releaseDate: string
  /** seconds */
  duration: number
  thumbnailUrl: string
  primaryVideoId: string
  alternativeVideoIds: string[]
  storylineId: string | null
  characterIds: string[]
  tags: string[]
  isFeatured: boolean
  isPublished: boolean
  /** YouTube public view count captured during sync (no extra quota cost). */
  youtubeViewCount?: number
  /** Plays observed by this platform (server-validated heartbeats). */
  platformPlays?: number
  /** Where the record came from: youtube sync, manual admin, csv/json import, demo seed. */
  source?: 'youtube' | 'manual' | 'import' | 'demo'
  /** Last time YouTube metadata was refreshed (ISO) — used for retention policy. */
  syncedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

/** Lightweight shape for cards/lists. */
export type EpisodeCard = Pick<
  Episode,
  | 'episodeNumber'
  | 'title'
  | 'releaseDate'
  | 'duration'
  | 'thumbnailUrl'
  | 'primaryVideoId'
  | 'storylineId'
  | 'description'
>

export interface Storyline {
  slug: string
  title: string
  description: string
  coverImage: string
  startEpisode: number
  endEpisode: number
  /** Episode numbers, chronological */
  episodeIds: number[]
  characterIds: string[]
  category?: string
  createdAt?: string
  updatedAt?: string
}

export interface Character {
  slug: string
  name: string
  description: string
  /** Only set for images you have rights to use. Empty → monogram. */
  imageUrl: string
  /** Lowercase keywords used to auto-link episodes by title/description. */
  aliases: string[]
  relatedEpisodeIds: number[]
  createdAt?: string
  updatedAt?: string
}

export type SortKey = 'newest' | 'oldest' | 'unwatched' | 'most-watched' | 'longest' | 'shuffle'
export type WatchedFilter = 'all' | 'watched' | 'unwatched'

export interface EpisodeQuery {
  q?: string
  year?: number
  storyline?: string
  character?: string
  /** Inclusive episode-number range, e.g. from 4801 to 4900. */
  from?: number
  to?: number
  sort?: SortKey
  page?: number
  limit?: number
  watchedFilter?: WatchedFilter
  /** Episode numbers the visitor has watched (sent from LocalStorage). */
  watched?: number[]
  seed?: number
}

export interface Paginated<T> {
  items: T[]
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface CommentDTO {
  id: string
  episodeId: number
  displayName: string
  avatar: string
  comment: string
  likes: number
  likedByMe: boolean
  isMine: boolean
  edited: boolean
  createdAt: string
}

export interface LeaderboardEntry {
  rank: number
  displayName: string
  avatar: string
  validatedWatchCount: number
  totalWatchTime: number
  currentStreak: number
  fanLevel: string
  isMe?: boolean
}

export interface CatalogStats {
  totalEpisodes: number
  firstEpisode: number
  lastEpisode: number
  years: number[]
  source: 'mongodb' | 'json'
}
