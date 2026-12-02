import type { CatalogStats, Character, Episode, EpisodeCard, EpisodeQuery, Paginated, Storyline } from '@/types'

export interface StorylineSummary extends Storyline {
  episodeCount: number
  /** Thumbnail of the first episode, used when no cover image is configured. */
  fallbackCover: string
}

export interface CharacterSummary extends Character {
  episodeCount: number
}

/** Read-side catalogue contract implemented by MongoDB and the JSON snapshot. */
export interface CatalogRepository {
  readonly source: 'mongodb' | 'json'
  getStats(): Promise<CatalogStats>
  getFeatured(): Promise<Episode | null>
  listEpisodes(query: EpisodeQuery): Promise<Paginated<EpisodeCard>>
  getEpisode(episodeNumber: number): Promise<Episode | null>
  getAdjacent(episodeNumber: number): Promise<{ prev: EpisodeCard | null; next: EpisodeCard | null }>
  getEpisodesByNumbers(numbers: number[]): Promise<EpisodeCard[]>
  getLatest(limit: number): Promise<EpisodeCard[]>
  getClassics(limit: number): Promise<EpisodeCard[]>
  getPopular(limit: number): Promise<EpisodeCard[]>
  getMostWatched(limit: number): Promise<EpisodeCard[]>
  getRelated(episode: Episode, limit: number): Promise<EpisodeCard[]>
  getRandomEpisodeNumber(): Promise<number | null>
  recommend(recentWatched: number[], limit: number): Promise<EpisodeCard[]>
  listStorylines(): Promise<StorylineSummary[]>
  getStoryline(slug: string): Promise<StorylineSummary | null>
  getStorylineEpisodes(slug: string): Promise<EpisodeCard[]>
  listCharacters(): Promise<CharacterSummary[]>
  getCharacter(slug: string): Promise<CharacterSummary | null>
  getCharacters(slugs: string[]): Promise<CharacterSummary[]>
}
