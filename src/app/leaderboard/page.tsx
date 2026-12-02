import type { Metadata } from 'next'
import { getStats } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { LeaderboardView } from '@/components/leaderboard/leaderboard-view'

export const revalidate = 300
export const metadata: Metadata = { title: 'Fan Leaderboard', description: 'The most devoted Gokuldham Noir fans, ranked by server-verified watch time.' }

export default async function LeaderboardPage() {
  const stats = await getStats()
  return (
    <>
      <PageHeader
        eyebrow="Hall of Fame"
        title={<>The most <em className="text-gold">devoted</em> fans.</>}
        intro="Rankings count only playback the server observed in real time — one episode at a time, never more than its runtime. Numbers typed or stored in a browser are never trusted."
      />
      <LeaderboardView totalEpisodes={stats.totalEpisodes} />
    </>
  )
}
