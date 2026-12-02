import type { Metadata } from 'next'
import { listStorylines } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { WatchlistView } from '@/components/collection/watchlist-view'

export const revalidate = 300
export const metadata: Metadata = { title: 'Watchlist', robots: { index: false } }

export default async function WatchlistPage() {
  const storylines = await listStorylines()
  return (
    <>
      <PageHeader eyebrow="Your Private Collection" title={<>Saved for <em className="text-gold">later.</em></>} intro="Your watchlist, favourite episodes and saved storylines live only in this browser." />
      <WatchlistView storylines={storylines} />
    </>
  )
}
