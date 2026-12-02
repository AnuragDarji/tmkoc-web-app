import Link from 'next/link'
import { Wordmark } from './wordmark'

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-noir">
      <div className="page grid gap-12 py-16 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <div className="inline-block">
            <Wordmark compact />
          </div>
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-stone">
            A fan-made private cinema for <em className="font-display text-ivory">Taarak Mehta Ka Ooltah Chashmah</em>. Every episode plays from official YouTube
            uploads through the YouTube player — nothing is downloaded or re-hosted.
          </p>
        </div>
        <nav aria-label="Footer — explore" className="grid content-start gap-3 text-sm">
          <p className="eyebrow mb-2">Explore</p>
          <Link className="text-stone hover:text-ivory" href="/episodes">All Episodes</Link>
          <Link className="text-stone hover:text-ivory" href="/storylines">Storylines</Link>
          <Link className="text-stone hover:text-ivory" href="/characters">Characters</Link>
          <Link className="text-stone hover:text-ivory" href="/leaderboard">Fan Leaderboard</Link>
        </nav>
        <nav aria-label="Footer — about" className="grid content-start gap-3 text-sm">
          <p className="eyebrow mb-2">About</p>
          <Link className="text-stone hover:text-ivory" href="/about">About &amp; disclaimer</Link>
          <Link className="text-stone hover:text-ivory" href="/about#privacy">Privacy</Link>
          <a className="text-stone hover:text-ivory" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a>
          <a className="text-stone hover:text-ivory" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>
        </nav>
      </div>
      <div className="hairline" />
      <div className="page flex flex-col gap-2 py-6 text-[0.7rem] leading-relaxed text-muted sm:flex-row sm:justify-between">
        <p>Unofficial fan project. Show, characters, videos and trademarks belong to their respective owners.</p>
        <p>Video playback &amp; metadata via YouTube API Services.</p>
      </div>
    </footer>
  )
}
