/**
 * JSON dataset helpers shared by sync, import, export, admin and demo scripts.
 * data/*.json are the import/export/backup format; MongoDB is the production source of truth.
 */
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { characterSchema, episodeSchema, storylineSchema } from '../../src/lib/validation/schemas'
import type { Character, Episode, Storyline } from '../../src/types'
import { parseIsoDuration, youtubeThumb } from '../../src/utils/format'

export const DATA_DIR = path.join(process.cwd(), 'data')
export const FILES = {
  episodes: path.join(DATA_DIR, 'episodes.json'),
  storylines: path.join(DATA_DIR, 'storylines.json'),
  characters: path.join(DATA_DIR, 'characters.json'),
  sync: path.join(DATA_DIR, 'youtube-sync.json'),
}

export function readJsonFile<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  } catch {
    return fallback
  }
}

/** Atomic write (temp file + rename) so a crash never leaves a half-written dataset. */
export function writeJsonFile(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n')
  fs.renameSync(tmp, file)
}

export const readEpisodes = () => readJsonFile<Episode[]>(FILES.episodes, [])
export const readStorylines = () => readJsonFile<Storyline[]>(FILES.storylines, [])
export const readCharacters = () => readJsonFile<Character[]>(FILES.characters, [])

export function writeEpisodes(list: Episode[]) {
  writeJsonFile(FILES.episodes, [...list].sort((a, b) => a.episodeNumber - b.episodeNumber))
}

/**
 * Accepts canonical records AND the lightweight sync format
 * ({ youtubeVideoId, publishedAt, duration: "PT24M30S" }) and returns a canonical record.
 */
export function normalizeEpisodeInput(raw: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = { ...raw }
  if (r.youtubeVideoId && !r.primaryVideoId) r.primaryVideoId = r.youtubeVideoId
  if (r.publishedAt && !r.releaseDate) r.releaseDate = r.publishedAt
  if (typeof r.duration === 'string') {
    r.duration = /^P/.test(r.duration) ? parseIsoDuration(r.duration) : Number(r.duration) || 0
  }
  if (typeof r.alternativeVideoIds === 'string') r.alternativeVideoIds = splitList(r.alternativeVideoIds)
  if (typeof r.characterIds === 'string') r.characterIds = splitList(r.characterIds)
  if (typeof r.tags === 'string') r.tags = splitList(r.tags)
  for (const k of ['isFeatured', 'isPublished']) {
    if (typeof r[k] === 'string') r[k] = ['true', '1', 'yes'].includes(String(r[k]).toLowerCase())
  }
  if (r.storylineId === '' || r.storylineId === undefined) r.storylineId = null
  if (!r.thumbnailUrl && typeof r.primaryVideoId === 'string' && r.primaryVideoId) {
    r.thumbnailUrl = youtubeThumb(r.primaryVideoId)
  }
  delete r.youtubeVideoId
  delete r.publishedAt
  delete r._id
  delete r.__v
  delete r.createdAt
  delete r.updatedAt
  return r
}

function splitList(s: string): string[] {
  return s
    .split(/[;|,]/)
    .map((x) => x.trim())
    .filter(Boolean)
}

export interface ValidationIssue {
  index: number
  episodeNumber?: unknown
  errors: string[]
}

export interface ValidationResult {
  valid: Episode[]
  invalid: ValidationIssue[]
  duplicateNumbers: { episodeNumber: number; indexes: number[] }[]
  duplicateVideoIds: { videoId: string; episodeNumbers: number[] }[]
}

/** Validates a batch and reports duplicate episode numbers and video IDs. */
export function validateEpisodes(rows: Record<string, unknown>[]): ValidationResult {
  const valid: Episode[] = []
  const invalid: ValidationIssue[] = []
  const seen = new Map<number, number[]>()
  rows.forEach((row, index) => {
    const parsed = episodeSchema.safeParse(normalizeEpisodeInput(row))
    if (!parsed.success) {
      invalid.push({
        index,
        episodeNumber: row.episodeNumber,
        errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'record'}: ${i.message}`),
      })
      return
    }
    const ep = parsed.data as Episode
    seen.set(ep.episodeNumber, [...(seen.get(ep.episodeNumber) ?? []), index])
    valid.push(ep)
  })
  const duplicateNumbers = [...seen.entries()].filter(([, idx]) => idx.length > 1).map(([episodeNumber, indexes]) => ({ episodeNumber, indexes }))
  const byVideo = new Map<string, number[]>()
  for (const ep of valid) {
    if (!ep.primaryVideoId) continue
    byVideo.set(ep.primaryVideoId, [...(byVideo.get(ep.primaryVideoId) ?? []), ep.episodeNumber])
  }
  const duplicateVideoIds = [...byVideo.entries()]
    .filter(([, nums]) => new Set(nums).size > 1)
    .map(([videoId, episodeNumbers]) => ({ videoId, episodeNumbers }))
  return { valid, invalid, duplicateNumbers, duplicateVideoIds }
}

export type MergeMode = 'upsert' | 'skip-existing' | 'replace'

/** Merge incoming episodes into an existing list keyed by episodeNumber. */
export function mergeEpisodes(existing: Episode[], incoming: Episode[], mode: MergeMode = 'upsert') {
  const map = new Map(existing.map((e) => [e.episodeNumber, e]))
  const added: number[] = []
  const updated: number[] = []
  const skipped: number[] = []
  const unchanged: number[] = []
  if (mode === 'replace') map.clear()
  for (const ep of incoming) {
    const prev = map.get(ep.episodeNumber)
    if (!prev) {
      map.set(ep.episodeNumber, { ...ep, createdAt: ep.createdAt ?? new Date().toISOString() })
      added.push(ep.episodeNumber)
    } else if (mode === 'skip-existing') {
      skipped.push(ep.episodeNumber)
    } else {
      const next = { ...prev, ...ep }
      if (JSON.stringify(stripTimes(prev)) === JSON.stringify(stripTimes(next))) unchanged.push(ep.episodeNumber)
      else {
        map.set(ep.episodeNumber, { ...next, updatedAt: new Date().toISOString() })
        updated.push(ep.episodeNumber)
      }
    }
  }
  return { list: [...map.values()].sort((a, b) => a.episodeNumber - b.episodeNumber), added, updated, skipped, unchanged }
}

function stripTimes(e: Episode) {
  const { createdAt: _c, updatedAt: _u, syncedAt: _s, ...rest } = e
  void _c
  void _u
  void _s
  return rest
}

/** Link episodes to characters by matching aliases in title/description/tags (whole words). */
export function autoLinkCharacters(episodes: Episode[], characters: Character[]): number {
  let links = 0
  const matchers = characters.map((c) => ({
    slug: c.slug,
    rx: c.aliases.length ? new RegExp(`\\b(?:${c.aliases.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null,
  }))
  for (const ep of episodes) {
    const hay = `${ep.title} ${ep.tags.join(' ')}`
    for (const m of matchers) {
      if (m.rx && m.rx.test(hay) && !ep.characterIds.includes(m.slug)) {
        ep.characterIds = [...ep.characterIds, m.slug]
        links++
      }
    }
  }
  return links
}

export function validateStorylines(rows: unknown[]) {
  return z.array(storylineSchema).safeParse(rows)
}
export function validateCharacters(rows: unknown[]) {
  return z.array(characterSchema).safeParse(rows)
}

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') inQuotes = false
      else field += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''))
  if (!header) return []
  const keys = header.map((h) => h.trim().replace(/^﻿/, ''))
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])))
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const esc = (v: unknown) => {
    const s = Array.isArray(v) ? v.join(';') : v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))].join('\n') + '\n'
}
