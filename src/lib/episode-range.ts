/** Shared by the server page and the client discovery UI (keep free of 'use client'). */

/** Episodes per range chip (1–100, 101–200 … 4801–4900). */
export const RANGE_SIZE = 100

/** "4801-4900" → { from: 4801, to: 4900 }; anything else → null. */
export function parseRange(value: string): { from: number; to: number } | null {
  const m = /^(\d{1,5})-(\d{1,5})$/.exec(value)
  if (!m) return null
  const from = Number(m[1])
  const to = Number(m[2])
  return from >= 1 && to >= from && to - from < 1000 ? { from, to } : null
}

/** Newest range first: 4801-4900, 4701-4800, … 1-100. */
export function buildRanges(lastEpisode: number, size = RANGE_SIZE) {
  const out: { value: string; label: string; from: number; to: number }[] = []
  const top = Math.ceil(Math.max(0, lastEpisode) / size)
  for (let i = top; i >= 1; i--) {
    const from = (i - 1) * size + 1
    const to = i * size
    out.push({ value: `${from}-${to}`, label: `${from}–${to}`, from, to })
  }
  return out
}
