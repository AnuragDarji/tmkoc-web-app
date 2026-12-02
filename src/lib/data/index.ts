import 'server-only'
import { hasDatabase } from '@/config/server'
import type { CatalogRepository } from './repository'
import { JsonRepository } from './json-repository'
import { MongoRepository } from './mongo-repository'

export type { CatalogRepository, StorylineSummary, CharacterSummary } from './repository'

const json = new JsonRepository()
let mongo: MongoRepository | null = null
let warned = false

/** Opt-in only: serve the bundled JSON snapshot when MongoDB is down (logged on every use). */
export const jsonFallbackEnabled = () => process.env.CATALOG_JSON_FALLBACK === 'true'

/**
 * - No MONGODB_URI → read-only JSON dataset (local development / demo).
 * - MONGODB_URI set → MongoDB is the source of truth. If it is unavailable, errors propagate
 *   so routes answer 503 and pages show the error state — we never silently serve empty
 *   or possibly-stale data unless CATALOG_JSON_FALLBACK=true is set explicitly.
 */
export function getCatalog(): CatalogRepository {
  if (!hasDatabase()) {
    if (!warned && process.env.NODE_ENV !== 'test') {
      warned = true
      console.warn('[catalog] MONGODB_URI not set — serving read-only JSON dataset from /data.')
    }
    return json
  }
  mongo ??= new MongoRepository()
  return jsonFallbackEnabled() ? withFallback(mongo, json) : mongo
}

function withFallback(primary: CatalogRepository, fallback: CatalogRepository): CatalogRepository {
  return new Proxy(primary, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== 'function') return value
      return async (...args: unknown[]) => {
        try {
          return await value.apply(target, args)
        } catch (err) {
          console.error(`[catalog] MongoDB ${String(prop)} failed — CATALOG_JSON_FALLBACK serving JSON snapshot. (${(err as Error).name})`)
          const fb = Reflect.get(fallback, prop) as (...a: unknown[]) => unknown
          return fb.apply(fallback, args)
        }
      }
    },
  })
}
