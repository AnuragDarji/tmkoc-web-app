/**
 * Tells the deployed site to refresh cached data after scripts change MongoDB.
 * Needs REVALIDATE_SECRET and REVALIDATE_URL (or NEXT_PUBLIC_SITE_URL). Skips quietly otherwise —
 * cached data then refreshes on its time-based expiry (5 min – 6 h).
 */
export async function notifyRevalidate(tags: string[]) {
  const secret = process.env.REVALIDATE_SECRET
  const base = (process.env.REVALIDATE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  if (!secret || !base || !tags.length) {
    console.log('  • Cache revalidation skipped (set REVALIDATE_SECRET + REVALIDATE_URL to refresh the live site instantly)')
    return
  }
  const unique = [...new Set(tags)]
  for (let i = 0; i < unique.length; i += 200) {
    const batch = unique.slice(i, i + 200)
    try {
      const res = await fetch(`${base}/api/revalidate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ tags: batch }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch (err) {
      console.warn(`  ⚠ Cache revalidation failed (${(err as Error).message}); data refreshes on expiry instead.`)
      return
    }
  }
  console.log(`  • Revalidated ${unique.length} cache tag(s) on ${base}`)
}
