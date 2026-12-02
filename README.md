# Gokuldham Noir — Luxury Noir TMKOC Episode Platform

A cinematic, no-login episode discovery and streaming platform for **Taarak Mehta Ka Ooltah Chashmah**, built with Next.js (App Router), TypeScript, Tailwind CSS v4, Framer Motion and MongoDB.

- **Playback** uses the official YouTube IFrame Player only. Nothing is downloaded or re-hosted.
- **Metadata** comes from the YouTube Data API through controlled, quota-aware server scripts.
- **Normal visitors trigger zero YouTube Data API requests.** Pages read MongoDB (or the bundled JSON snapshot).
- **No accounts.** History, progress, watchlist, favourites and fan stats live in the visitor's browser (LocalStorage).

> Unofficial fan project. The show, characters, videos and trademarks belong to their owners. Avatars and character plates are original typographic designs, not official artwork.

---

## Contents

1. [Installing dependencies](#1-installing-dependencies)
2. [Configuring MongoDB Atlas](#2-configuring-mongodb-atlas)
3. [Configuring YouTube API credentials](#3-configuring-youtube-api-credentials)
4. [Initial YouTube data import](#4-performing-the-initial-youtube-data-import)
5. [Incremental YouTube synchronisation](#5-running-incremental-youtube-synchronisation)
6. [The JSON dataset](#6-understanding-the-json-dataset)
7. [Importing and exporting episode data](#7-importing-and-exporting-episode-data)
8. [Starting the development server](#8-starting-the-development-server)
9. [Production builds](#9-running-production-builds)
10. [Deploying to Vercel](#10-deploying-to-vercel)
11. [Managing and updating episodes](#11-managing-and-updating-episodes)
12. [API quota management](#12-understanding-api-quota-management)
13. [Testing](#13-testing)
14. [Architecture](#14-architecture) · [Security & anti-abuse](#15-security--anti-abuse) · [Environment variables](#16-environment-variables)
17. [MongoDB connections, caching & Vercel reliability](#17-mongodb-connections-caching--vercel-reliability)

---

## Quick start (60 seconds, no keys needed)

```bash
npm install
npm run dev            # http://localhost:3000
```

Without `MONGODB_URI` the site serves the bundled **demo dataset** (600 placeholder episodes, read-only). Demo records have no video IDs, so they show an elegant "not yet linked" state. Your first real `npm run youtube:sync` replaces them automatically.

---

## 1. Installing dependencies

Requirements: **Node.js ≥ 20.9** (22 recommended, see `.nvmrc`) and npm.

```bash
npm install
cp .env.example .env.local
```

Runtime dependencies: `next`, `react`, `mongoose`, `zod`, `framer-motion`, `lucide-react`, `react-hook-form`, `@hookform/resolvers`, `server-only`. There are no auth, Cloudinary or image-upload dependencies.

## 2. Configuring MongoDB Atlas

1. Create a free cluster at <https://cloud.mongodb.com>.
2. **Database Access** → add a database user with *readWrite* on your database.
3. **Network Access** → allow your IP for development, and `0.0.0.0/0` (or Vercel's egress IPs) for production.
4. **Connect → Drivers** → copy the connection string into `.env.local`:

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=tmkoc
ANON_HASH_SECRET=<run: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
```

5. Create indexes and load the current JSON dataset:

```bash
npm run db:indexes
npm run episodes:import
```

Collections: `episodes`, `storylines`, `characters`, `comments`, `leaderboard`, `watch_sessions`, `rate_limits` (TTL-expiring).

If MongoDB becomes unreachable at runtime, APIs answer **503** with a safe message, and pages already in the cache keep serving their last good version. Episode data is never silently replaced. To serve the bundled JSON snapshot during outages instead, set `CATALOG_JSON_FALLBACK=true` (every use is logged). See [section 17](#17-mongodb-connections-caching--vercel-reliability).

## 3. Configuring YouTube API credentials

1. Go to <https://console.cloud.google.com/> → create a project.
2. **APIs & Services → Library** → enable **YouTube Data API v3**.
3. **Credentials → Create credentials → API key**. Restrict it to the YouTube Data API v3. It is only used server-side and is never sent to browsers.
4. Find the official channel ID(s): open the channel on YouTube → **About** → **Share channel → Copy channel ID** (it starts with `UC…`).

```env
YOUTUBE_API_KEY=AIza...
YOUTUBE_CHANNEL_IDS=UCxxxxxxxxxxxxxxxxxxxxxx,UCyyyyyyyyyyyyyyyyyyyyyy   # first = primary
YOUTUBE_TITLE_FILTER=taarak mehta
```

Uploads from the first channel are preferred as the primary video. Uploads from other channels and short versions are stored as **alternative video IDs**, which the player tries automatically if the primary can't be embedded.

## 4. Performing the initial YouTube data import

```bash
npm run youtube:sync
```

On the first run the script:

1. calls `channels.list` once per channel (1 unit each) and caches the uploads-playlist ID in `data/youtube-sync.json`;
2. pages through the uploads playlist with `playlistItems.list` (1 unit per 50 videos);
3. fetches durations, thumbnails and descriptions with batched `videos.list` (1 unit per 50 videos);
4. parses episode numbers from titles (`YOUTUBE_EPISODE_NUMBER_REGEX`) and filters by `YOUTUBE_TITLE_FILTER`;
5. normalises and validates the data, auto-links characters by name, and writes `data/episodes.json`;
6. upserts changed records into MongoDB when `MONGODB_URI` is set;
7. writes a report to `data/sync-reports/`.

Cost estimate: ~5,000 uploads ≈ 100 + 100 + 2 = **~202 units** (the default daily quota is 10,000). `search.list` (100 units per call) is never used.

Videos whose titles don't contain an episode number are listed under `unmatched` in the report. Adjust the regex if your channel uses a different title format.

## 5. Running incremental YouTube synchronisation

```bash
npm run youtube:sync                    # incremental: stops at already-known uploads
npm run youtube:sync -- --force         # ignore YOUTUBE_SYNC_INTERVAL_HOURS
npm run youtube:sync -- --full          # re-walk all uploads (still fetches details only for NEW videos)
npm run youtube:sync -- --refresh-stale # refresh metadata older than YOUTUBE_METADATA_REFRESH_DAYS
npm run youtube:sync -- --dry-run       # fetch + report, write nothing
npm run youtube:sync -- --no-db         # update JSON only
npm run youtube:quota                   # status: quota usage, recent runs, logs (0 API calls)
```

An incremental run reads the newest playlist page(s) until it reaches videos it already knows. It then requests details only for new videos, or for known videos whose YouTube title changed, skipping duplicates. A typical daily run costs **2–4 units**.

**Scheduling.** `.github/workflows/youtube-sync.yml` runs every 6 hours (edit the cron line), commits the updated JSON and updates MongoDB. Set repository secrets `YOUTUBE_API_KEY` and `MONGODB_URI`, plus the variable `YOUTUBE_CHANNEL_IDS`. You can also trigger it manually with a mode. Any cron or CI runner works the same way; the script enforces `YOUTUBE_SYNC_INTERVAL_HOURS` itself.

Exit codes: `0` success or skipped · `1` configuration error · `2` failed · `3` partial (progress saved, e.g. quota hit mid-run).

## 6. Understanding the JSON dataset

| File | Purpose |
|---|---|
| `data/episodes.json` | Canonical episode records (array, sorted by `episodeNumber`) |
| `data/storylines.json` | Curated story arcs |
| `data/characters.json` | Character records with `aliases` used for auto-linking |
| `data/youtube-sync.json` | Sync state: uploads playlists, last success, last error, quota ledger, run history |
| `data/sync-reports/*.json` | Per-run reports (added/updated/duplicates/unmatched/quota) |
| `data/import-reports/*.json` | Validation and duplicate reports from imports |

The JSON files are the initial dataset, the import/export format, a backup and the synchronisation artifact. MongoDB is the production source of truth. The website never re-reads JSON per request: the fallback snapshot is loaded once per server instance.

Episode record (canonical):

```json
{
  "episodeNumber": 4820,
  "title": "Lalten Baba Faces The Ghost",
  "description": "…",
  "releaseDate": "2026-09-19",
  "duration": 1247,
  "thumbnailUrl": "https://i.ytimg.com/vi/VIDEO_ID/maxresdefault.jpg",
  "primaryVideoId": "VIDEO_ID",
  "alternativeVideoIds": ["ALT_ID"],
  "storylineId": null,
  "characterIds": ["jethalal-gada"],
  "tags": [],
  "isFeatured": false,
  "isPublished": true,
  "youtubeViewCount": 120345,
  "source": "youtube",
  "syncedAt": "2026-09-20T06:17:00.000Z"
}
```

Imports also accept the lightweight format `{ "youtubeVideoId", "publishedAt", "duration": "PT24M30S" }`.

## 7. Importing and exporting episode data

```bash
npm run episodes:import                                   # data/*.json → MongoDB (initial load / restore)
npm run episodes:import -- --file new-episodes.csv        # CSV → JSON dataset (+ MongoDB)
npm run episodes:import -- --file batch.json --mode skip-existing
npm run episodes:import -- --file batch.csv --dry-run     # validate only → data/import-reports/
npm run episodes:export                                   # MongoDB → data/*.json
npm run episodes:export -- --out backups/2026-12-01 --csv # backup folder + CSV
npm run episodes:export -- --from-json --csv              # JSON → CSV without a database
```

Modes: `upsert` (default), `skip-existing`, `replace`. Every import validates records with Zod and reports invalid rows, duplicate episode numbers and duplicate video IDs.

CSV columns: `episodeNumber,title,description,releaseDate,duration,primaryVideoId,alternativeVideoIds,storylineId,characterIds,tags,isFeatured,isPublished,thumbnailUrl`. Lists use `;`.

## 8. Starting the development server

```bash
npm run dev    # http://localhost:3000
```

## 9. Running production builds

```bash
npm run typecheck && npm run lint && npm test
npm run build
npm start
```

## 10. Deploying to Vercel

1. Push the repository to GitHub and **Import Project** in Vercel (framework: Next.js, defaults are fine).
2. Add environment variables (Production + Preview): `MONGODB_URI`, `MONGODB_DB`, `ANON_HASH_SECRET`, `REVALIDATE_SECRET`, `NEXT_PUBLIC_SITE_URL` (your domain), `MONGODB_MAX_POOL_SIZE` (5–10), and optionally the feature flags. MongoDB must be reachable during `next build`, because cached pages are pre-rendered from it. **Do not** add `YOUTUBE_API_KEY` to Vercel: the website never needs it. Keep it in your sync runner (GitHub Actions secrets).
3. In MongoDB Atlas, allow Vercel to connect (Network Access).
4. Deploy. Pages are cached with ISR (5 min) and episode/storyline pages render on first visit.
5. Run the sync workflow. Give the sync runner `REVALIDATE_SECRET` and `REVALIDATE_URL=https://your-domain` so new episodes appear immediately, not only when the cache expires.
6. Check `https://your-domain/api/health`. It returns `200` with the database `latencyMs`, or `503` if MongoDB is unreachable. Point an uptime monitor at it.

Vercel's filesystem is read-only, so run sync and imports from your machine or CI, not inside the deployment.

## 11. Managing and updating episodes

There is deliberately **no web admin and no admin login**. Management happens through a CLI that only runs where you hold the repository and credentials. Each command updates the JSON dataset **and** MongoDB.

```bash
npm run admin -- help
npm run admin -- episode:add --number 4821 --title "…" --video VIDEO_ID --date 2026-09-22 --duration 1290
npm run admin -- episode:edit 4821 --title "Better title"       # marks it manual (sync won't overwrite text)
npm run admin -- episode:videos 4821 --primary NEW_ID --add-alt OLD_ID
npm run admin -- episode:feature 4821 --only                     # featured hero on the homepage
npm run admin -- episode:archive 4821                            # hide; episode:restore to undo
npm run admin -- episode:delete 4821 --yes
npm run admin -- storyline:create --title "Gokuldham Goes to Goa" --start 1500 --end 1512 --characters jethalal-gada,taarak-mehta
npm run admin -- storyline:assign gokuldham-goes-to-goa --range 1513-1515
npm run admin -- character:link babita-iyer --episodes 1200,1201
npm run admin -- validate
```

The homepage hero uses the newest `isFeatured` episode, falling back to the latest episode.

## 12. Understanding API quota management

All Data API traffic goes through one client (`src/lib/youtube/client.ts`):

- **Quota ledger** per Pacific-time day (when Google resets quota), broken down by operation, saved in `youtube-sync.json`. View it with `npm run youtube:quota`.
- **Local budget** (`YOUTUBE_DAILY_QUOTA_BUDGET`): the client refuses a request that would exceed it.
- **Quota exceeded → no retries.** The day is marked exhausted. Later runs make zero calls until the next Pacific day, and the error is saved. The website keeps serving existing data.
- **Transient errors** (5xx, rate limits, network) retry with exponential backoff and jitter.
- **Batching and pagination:** 50 items per call, playlist paging stops at known videos, and the uploads-playlist ID is cached permanently.
- **Request caching:** responses are cached on disk for `YOUTUBE_CACHE_TTL_MINUTES`, so a re-run spends no quota.
- **Cheap operations only:** `channels.list`, `playlistItems.list` and `videos.list` (1 unit each). No `search.list`, comments, captions or per-video statistics calls. View counts come free in the same batched `videos.list`.
- **Freshness / retention:** `--refresh-stale` re-fetches metadata older than `YOUTUBE_METADATA_REFRESH_DAYS` (default 30, in line with the YouTube API Services Developer Policies) and unpublishes records whose videos no longer exist. Review the current policies for your use case at <https://developers.google.com/youtube/terms/developer-policies>.

Data flow: **YouTube Data API → sync script → JSON dataset → MongoDB → Next.js → YouTube IFrame Player**.

## 13. Testing

```bash
npm test            # 43 unit/integration tests (Node test runner, no network)
npm run typecheck
npm run lint
```

Coverage includes:

- **Sync engine** against a fake YouTube API: initial import, demo replacement, incremental early-stop, duplicates, alternative IDs, character linking, schedule skip, quota exhaustion (no retries, zero calls until reset), local budget guard, transient retry/backoff, stale refresh and unpublishing.
- **Import/export:** CSV parsing round-trip, validation, duplicate numbers and video IDs, merge modes, lightweight format.
- **Catalogue logic:** search, filters, all six sorts, stable seeded shuffle, pagination, recommendations.
- **MongoDB pipelines:** the real discovery aggregation runs in an in-memory MongoDB engine (mingo) and must match the JSON logic exactly.
- **Guard:** website code must never import the YouTube Data API client.
- **Connection layer:** missing URI, 50 concurrent cold starts sharing one connection, warm reuse, failure + retry, outage cooldown with exponential growth, dropped-connection reconnect, serverless option limits, secret redaction, and a guard that nothing outside `connect.ts` calls `mongoose.connect()`.

Manual checklist: search (`/`), filters, sorting, a watch page (progress saves every 5 s, resume, next/previous, autoplay countdown), watchlist and history persistence after refresh, storyline continue, certificate download, and mobile drawer.

## 14. Architecture

```
src/
  app/                 routes (Server Components) + api/ route handlers
  components/          ui · layout · home · episodes · player · storylines · characters
                       profile · leaderboard · comments · collection
  config/              site.ts (public) · server.ts (server-only)
  hooks/               LocalStorage hooks (useSyncExternalStore)
  lib/data/            CatalogRepository: MongoRepository, JsonRepository, pure query logic + pipelines
  lib/db/              cached Mongoose connection
  lib/storage/         validated, versioned LocalStorage store + actions + stats
  lib/youtube/         Data API client, quota tracker, normaliser (scripts only)
  lib/security/        HMAC hashing, Mongo-backed rate limiting
  lib/validation/      Zod schemas
  models/              Episode · Storyline · Character · Comment · Leaderboard · WatchSession · RateLimit
  services/            catalog (cached reads) · comments · leaderboard · community flags
scripts/               youtube-sync · import-episodes · export-episodes · admin · generate-demo-data
data/                  JSON datasets, sync state, reports
tests/                 node:test suites
```

Public API (all read from MongoDB/JSON):

| Route | Purpose |
|---|---|
| `GET/POST /api/episodes` | Discovery (POST adds the local watched list for watched filters and "unwatched first") |
| `GET /api/search?q=` | Instant suggestions |
| `GET /api/episodes/random` · `POST /api/episodes/by-numbers` · `POST /api/episodes/recommend` | Helpers |
| `GET/POST /api/comments`, `PATCH/DELETE /api/comments/:id`, `POST …/like`, `POST …/report` | Anonymous comments |
| `POST /api/watch/heartbeat` · `GET /api/leaderboard` · `POST /api/leaderboard/profile` | Verified stats |
| `GET /api/health` | Real database ping, latency, connection state, pool settings (200/503) |
| `POST /api/revalidate` | Secret-protected cache-tag invalidation used by scripts |

## 15. Security & anti-abuse

- **No secrets in the browser.** The YouTube key and Mongo URI are server-only (`server-only` guard and a unit test). Raw anonymous tokens are never stored: only HMAC-SHA256 hashes keyed with `ANON_HASH_SECRET`.
- **Comment ownership:** the browser generates a random 32-byte token. Edit and delete require it, and the server compares hashes. Display names alone confer nothing.
- **Spam controls:** Zod validation, honeypot field, one comment per 20 s and 30 per day per token, 6 per minute per IP, at most one link, duplicate detection, repeated-character filter, reports that auto-hide comments at a threshold. Rate limits are Mongo-backed and shared across serverless instances.
- **Leaderboard verification:** the browser only sends heartbeats ("playing episode N, video V"). The server credits real elapsed time between beats (10–120 s gaps, at most 45 s each), one episode at a time per visitor, capped at the episode's runtime. A completion needs 85% server-observed time. Browser-reported totals are never accepted. Anonymous IDs can still be multiplied by a determined abuser, so the leaderboard is labelled "server-verified watch time", not identity-verified. Without a database it degrades to a **local-only** view rather than showing fabricated rankings.
- Comments and the leaderboard switch off independently (`COMMENTS_ENABLED`, `LEADERBOARD_ENABLED`) and disable themselves when MongoDB or the secret is missing.

## 16. Environment variables

See `.env.example` for the full annotated list. Minimum for production: `MONGODB_URI`, `ANON_HASH_SECRET`, `NEXT_PUBLIC_SITE_URL`. For sync: `YOUTUBE_API_KEY` and `YOUTUBE_CHANNEL_IDS`.

## Design system

Luxury Noir tokens live in `src/app/globals.css` (`@theme`): `#0E0D0B` background, `#171512` secondary, `#1C1915` cards, `#CBB68B` champagne gold, `#EFE9DD` ivory, `#A69D8D` / `#716B60` text, 1px `rgba(203,182,139,.22)` borders, `#28231B` hover. Typography: Bodoni Moda (display + italic) and Inter via `next/font/google`. Motion uses Framer Motion and respects `prefers-reduced-motion`.

## 17. MongoDB connections, caching & Vercel reliability

### One connection utility

`src/lib/db/connect.ts` exports `connectDB()`. It is the **only** place that calls `mongoose.connect()`, which a unit test enforces. API routes, services, the repository and the CLI scripts all use it.

- The connection and the in-flight connect promise are cached on `globalThis.mongooseCache`, so warm invocations and dev hot reloads reuse them.
- Concurrent cold-start requests await the same promise: 50 simultaneous requests open one connection.
- It checks `readyState`. A cached connection that dropped (`disconnected`/`disconnecting`) is discarded and re-established on the next request.
- A failed attempt clears the cached promise, so the next request can retry. During an outage it **fails fast** for a short, exponentially growing cooldown (`MONGODB_RETRY_COOLDOWN_MS`, doubling, max 15 s). That stops every request from opening sockets against a dead cluster. In testing, 120 requests during an outage made only 2 connection attempts.
- Defaults (all configurable): `maxPoolSize 10`, `minPoolSize 0`, `maxIdleTimeMS 30s`, `serverSelectionTimeoutMS 8s`, `connectTimeoutMS 10s`, `socketTimeoutMS 45s`, `waitQueueTimeoutMS 10s`, `bufferCommands false` (fail fast, never queue), `autoIndex` off in production. Use `npm run db:indexes` instead.
- Every query and aggregation gets a server-side `maxTimeMS` (`MONGODB_QUERY_TIMEOUT_MS`, default 8 s) via a schema plugin. API routes also set `maxDuration`.
- Web requests **never disconnect**. On Vercel, `attachDatabasePool()` from `@vercel/functions` lets the platform close idle sockets before an instance is suspended. CLI scripts disconnect when they finish.

### Pool sizing on Vercel

Each serverless instance has **its own** pool, so one global connection is never shared across instances. Worst case: `concurrent instances × MONGODB_MAX_POOL_SIZE`. Atlas shared tiers (M0/M2/M5) allow about 500 connections, so with `MONGODB_MAX_POOL_SIZE=5` you can sustain about 100 hot instances. Watch **Atlas → Metrics → Connections** and set an Atlas alert at about 80% of your tier's limit. Raise the pool only on dedicated tiers.

### Query caching

| Layer | What | Where |
|---|---|---|
| React `cache()` | De-duplicates identical reads within one render | `src/services/catalog.ts` |
| Next.js data cache (`unstable_cache`, tagged) | Shared catalogue data: featured, latest, classics, popular, most-watched, stats, episode, adjacent, related, storylines, characters, public listings and search | `src/services/catalog.ts` |
| Route cache (ISR) | Rendered pages (`revalidate = 300`, episode/storyline pages generated on first visit) | page files |
| CDN headers | Public GET APIs: `s-maxage=60, stale-while-revalidate=600` | `src/lib/http.ts` |

Time-based expiry ranges from 2 minutes (listings) to 6 hours (characters and classics). `unstable_cache` is used deliberately: this project doesn't enable Cache Components, and Next 16's docs recommend it for database data that should persist across deployments.

**Never cached as shared data:** anything personal. That covers listings that include the visitor's watched list, recommendations, watchlist/history lookups, comments (they carry `isMine`/`likedByMe`), the leaderboard, heartbeats and random picks.

**Invalidation:** tags are `catalog`, `episodes`, `episode:<n>`, `storylines`, `storyline:<slug>`, `characters`, `stats` and `popularity`. After writing to MongoDB, `youtube:sync`, `episodes:import` and `admin` call `POST /api/revalidate` with a Bearer `REVALIDATE_SECRET`. That uses stale-while-revalidate (`revalidateTag(tag, 'max')`), so visitors never wait on a cold query. Without the secret configured, data refreshes on expiry.

### Failure behaviour

| Situation | Result |
|---|---|
| Database unreachable or timing out | APIs → `503 {"code":"DB_UNAVAILABLE"}` with `Retry-After: 10`. Uncached pages show the error state with a retry button. Already-cached pages keep serving their last good version. |
| Unexpected error | `500 {"code":"INTERNAL"}` |
| Logs | Driver errors are logged server-side with URIs and credentials redacted. Responses never include connection strings, hosts or stack traces. |
| Empty data | Never substituted silently. The JSON snapshot is used only when `MONGODB_URI` is unset (local/demo) or `CATALOG_JSON_FALLBACK=true`. |

### Health check

`GET /api/health` pings MongoDB and reports `reachable`, `latencyMs`, `state`, connect attempts, consecutive failures, cooldown, pool settings and an error **category** only. It returns `200` when healthy and `503` when the configured database is unreachable.

### Verifying after deployment

```bash
curl -s https://your-domain/api/health | jq .database        # reachable: true, latencyMs
# 50 concurrent requests → all 200; Atlas connection count should rise by ≤ pool size per instance
seq 50 | xargs -P50 -I{} curl -s -o /dev/null -w "%{http_code}\n" "https://your-domain/api/episodes?page={}" | sort | uniq -c
```

Simulating an outage: temporarily remove your IP or Vercel's from Atlas Network Access. APIs return 503 within the server-selection timeout, `/api/health` turns `503`, and service recovers on the next request once access is restored.
