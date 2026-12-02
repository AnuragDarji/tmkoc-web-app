import type { Metadata } from 'next'
import { listStorylines } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { StorylinesBrowser } from '@/components/storylines/storylines-browser'

export const revalidate = 300
export const metadata: Metadata = {
  title: 'Storylines',
  description: 'Multi-episode TMKOC story arcs, organised chronologically for binge-watching.',
  alternates: { canonical: '/storylines' },
}

export default async function StorylinesPage() {
  const storylines = await listStorylines()
  return (
    <>
      <PageHeader
        eyebrow="Story Arcs"
        title={
          <>
            Stories told in <em className="text-gold">chapters.</em>
          </>
        }
        intro="Multi-episode arcs gathered in strict chronological order — independent of how you sort the main catalogue. Start from the first part or continue exactly where you stopped."
      />
      <StorylinesBrowser storylines={storylines} />
    </>
  )
}
