import type { Metadata } from 'next'
import { PageHeader } from '@/components/ui/section-heading'

export const metadata: Metadata = { title: 'About & Disclaimer', alternates: { canonical: '/about' } }

export default function AboutPage() {
  const block = 'max-w-3xl space-y-4 text-[0.95rem] leading-relaxed text-stone'
  return (
    <>
      <PageHeader eyebrow="About" title={<>A fan cinema, <em className="text-gold">built with care.</em></>} />
      <div className="page space-y-14">
        <section className={block}>
          <h2 className="eyebrow">What this is</h2>
          <p>Gokuldham Noir is an unofficial, non-commercial fan directory for <em>Taarak Mehta Ka Ooltah Chashmah</em>. It organises episodes, storylines and characters so fans can find and binge them easily.</p>
          <p>Every video plays through the official YouTube embedded player from the original uploads. Nothing is downloaded, re-hosted or modified, and YouTube advertising, branding and regional restrictions are respected.</p>
        </section>
        <section className={block}>
          <h2 className="eyebrow">Ownership</h2>
          <p>The series, its characters, videos, artwork and trademarks belong to their respective owners. This site uses no official artwork for characters — avatars and character plates are original typographic designs.</p>
        </section>
        <section id="privacy" className={block}>
          <h2 className="eyebrow">Privacy</h2>
          <p>There are no accounts. Watch history, progress, watchlist, favourites and fan statistics are stored only in your browser (LocalStorage).</p>
          <p>If you comment or join the leaderboard, the server stores your chosen display name and avatar, plus one-way hashes of a random browser token — never the token itself. Hashed network information is kept for rate-limiting and abuse prevention.</p>
          <p>The embedded player is provided by YouTube in privacy-enhanced mode and is subject to the <a className="text-gold hover:underline" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a> and <a className="text-gold hover:underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>.</p>
        </section>
        <section className={block}>
          <h2 className="eyebrow">Data freshness</h2>
          <p>Episode metadata (titles, descriptions, thumbnails, durations) is synchronised from YouTube API Services by scheduled server-side jobs and refreshed regularly. Visiting this site never calls the YouTube Data API.</p>
        </section>
      </div>
    </>
  )
}
