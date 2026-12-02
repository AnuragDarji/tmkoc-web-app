'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Shuffle } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'

export function RandomEpisode({ total }: { total: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function pick() {
    setBusy(true)
    setError(false)
    try {
      const r = await fetch('/api/episodes/random', { cache: 'no-store' })
      const { episodeNumber } = (await r.json()) as { episodeNumber: number | null }
      if (!episodeNumber) throw new Error('none')
      router.push(`/episode/${episodeNumber}`)
    } catch {
      setError(true)
      setBusy(false)
    }
  }
  if (!total) return null
  return (
    <Reveal as="section" className="page mt-24 sm:mt-32">
      <div className="relative grid items-center gap-10 border border-line px-6 py-14 sm:px-14 md:grid-cols-[1fr_auto]">
        <div className="absolute inset-2.5 border border-line/40" aria-hidden />
        <div className="relative">
          <p className="eyebrow mb-4">The Projectionist&apos;s Choice</p>
          <h2 className="font-display text-[2rem] leading-tight text-ivory sm:text-[2.75rem]">
            Can&apos;t decide? Let the reel <em className="text-gold">choose for you.</em>
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-stone">
            One click draws a random episode from all {total.toLocaleString('en-IN')} in the collection.
          </p>
          {error && <p className="mt-3 text-sm text-danger">Couldn&apos;t draw an episode — please try again.</p>}
        </div>
        <button type="button" onClick={pick} disabled={busy} className="btn btn-gold relative">
          <Shuffle className={`size-4 ${busy ? 'animate-spin' : ''}`} strokeWidth={1.25} />
          {busy ? 'Drawing…' : 'Random Episode'}
        </button>
      </div>
    </Reveal>
  )
}
