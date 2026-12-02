'use client'
import Link from 'next/link'
import { useEffect } from 'react'

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className="page flex min-h-[80svh] flex-col items-center justify-center pt-24 text-center">
      <p className="eyebrow">Intermission</p>
      <h1 className="mt-6 font-display text-[2.75rem] italic leading-none text-ivory sm:text-[4.5rem]">The projector jammed.</h1>
      <p className="mt-6 max-w-md text-sm text-stone">Something went wrong while loading this page — the episode database may be briefly unavailable. Your history and watchlist are safe in this browser.</p>
      <div className="mt-10 flex gap-3">
        <button onClick={reset} className="btn btn-gold">Try again</button>
        <Link href="/" className="btn btn-outline">Home</Link>
      </div>
    </div>
  )
}
