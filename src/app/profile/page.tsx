import type { Metadata } from 'next'
import { getStats, listStorylines } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { ProfileView } from '@/components/profile/profile-view'

export const revalidate = 300
export const metadata: Metadata = { title: 'Fan Profile', robots: { index: false } }

export default async function ProfilePage() {
  const [stats, storylines] = await Promise.all([getStats(), listStorylines()])
  return (
    <>
      <PageHeader eyebrow="Fan Profile" title={<>A fan, <em className="text-gold">anonymously.</em></>} intro="No sign-up, no password. Choose a name and an original monogram avatar, follow your statistics and download your certificate." />
      <ProfileView totalEpisodes={stats.totalEpisodes} storylineTitles={Object.fromEntries(storylines.map((s) => [s.slug, s.title]))} />
    </>
  )
}
