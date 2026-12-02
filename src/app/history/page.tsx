import type { Metadata } from 'next'
import { PageHeader } from '@/components/ui/section-heading'
import { HistoryView } from '@/components/collection/history-view'

export const metadata: Metadata = { title: 'Watch History', robots: { index: false } }

export default function HistoryPage() {
  return (
    <>
      <PageHeader eyebrow="Your Screenings" title={<>The <em className="text-gold">reel</em> so far.</>} intro="Recently watched, in-progress and completed episodes. Progress saves automatically while you watch and is kept privately in this browser." />
      <HistoryView />
    </>
  )
}
