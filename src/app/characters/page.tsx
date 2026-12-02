import type { Metadata } from 'next'
import { listCharacters, listStorylines } from '@/services/catalog'
import { PageHeader } from '@/components/ui/section-heading'
import { CharacterCard } from '@/components/characters/character-card'
import { Reveal } from '@/components/ui/reveal'
import { EmptyState } from '@/components/ui/empty-state'

export const revalidate = 300
export const metadata: Metadata = {
  title: 'Characters',
  description: 'The residents of Gokuldham Society — discover episodes featuring your favourite TMKOC characters.',
  alternates: { canonical: '/characters' },
}

export default async function CharactersPage() {
  const [characters, storylines] = await Promise.all([listCharacters(), listStorylines()])
  return (
    <>
      <PageHeader
        eyebrow="The Residents"
        title={
          <>
            The people of <em className="text-gold">Gokuldham.</em>
          </>
        }
        intro="Meet the society’s residents and find the episodes and storylines they feature in. Episodes are linked when a character is named in the official title or assigned by the curators."
      />
      <div className="page">
        {characters.length === 0 ? (
          <EmptyState title="No characters yet" body="Add character records to data/characters.json and import them." />
        ) : (
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {characters.map((c, i) => (
              <Reveal as="li" key={c.slug} delay={Math.min(i, 8) * 0.04}>
                <CharacterCard character={c} storylines={storylines.filter((s) => s.characterIds.includes(c.slug))} />
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
