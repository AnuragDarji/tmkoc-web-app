import Image from 'next/image'
import Link from 'next/link'
import type { CharacterSummary } from '@/lib/data/repository'
import { CharacterPlate } from '@/components/ui/monogram'
import { truncate } from '@/utils/format'

export function CharacterCard({ character, storylines }: { character: CharacterSummary; storylines: { slug: string; title: string }[] }) {
  return (
    <article className="group relative flex h-full flex-col border border-line transition-colors duration-500 hover:border-gold/55 hover:bg-noir-2">
      <div className="relative aspect-[4/3] overflow-hidden">
        {character.imageUrl ? (
          <Image src={character.imageUrl} alt={character.name} fill sizes="(max-width: 640px) 92vw, 25vw" className="object-cover" />
        ) : (
          <CharacterPlate name={character.name} className="h-full w-full transition-transform duration-[900ms] group-hover:scale-[1.04]" />
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="font-display text-2xl leading-tight text-ivory">
          <Link prefetch={false} href={`/character/${character.slug}`} className="after:absolute after:inset-0 group-hover:text-gold">
            {character.name}
          </Link>
        </h2>
        <p className="mt-3 flex-1 text-sm leading-relaxed text-stone">{truncate(character.description, 150)}</p>
        <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
          <span className="meta">{character.episodeCount ? `${character.episodeCount} linked episodes` : 'No linked episodes yet'}</span>
          {storylines.length > 0 && <span className="meta text-gold">{storylines.length} storylines</span>}
        </div>
      </div>
    </article>
  )
}
