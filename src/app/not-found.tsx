import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="page flex min-h-[80svh] flex-col items-center justify-center pt-24 text-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="mt-6 font-display text-[3rem] italic leading-none text-ivory sm:text-[5rem]">This reel is missing.</h1>
      <p className="mt-6 max-w-md text-sm leading-relaxed text-stone">The episode or page you were looking for isn’t in the collection — it may have been archived or the link is mistyped.</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-gold">Return home</Link>
        <Link href="/episodes" className="btn btn-outline">Browse episodes</Link>
      </div>
    </div>
  )
}
