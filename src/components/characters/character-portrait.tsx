'use client'
import Image from 'next/image'
import { useState } from 'react'
import { CharacterPlate } from '@/components/ui/monogram'
import { getCharacterAvatar } from '@/utils/fan'

type CharacterPortraitProps = {
  character: {
    slug: string
    name: string
    imageUrl?: string
    aliases?: string[]
  }
  sizes?: string
  className?: string
  imageClassName?: string
}

export function CharacterPortrait({
  character,
  sizes = '(max-width: 640px) 92vw, 25vw',
  className = '',
  imageClassName = '',
}: CharacterPortraitProps) {
  const avatar = getCharacterAvatar(character.slug, character.aliases)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (character.imageUrl && failedSrc !== character.imageUrl) {
    return (
      <Image
        src={character.imageUrl}
        alt={character.name}
        fill
        sizes={sizes}
        onError={() => setFailedSrc(character.imageUrl!)}
        className={`object-cover object-top ${imageClassName}`}
      />
    )
  }

  if (avatar && failedSrc !== avatar.src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar.src}
        alt={character.name}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailedSrc(avatar.src)}
        className={`h-full w-full object-cover object-top ${imageClassName}`}
      />
    )
  }

  return <CharacterPlate name={character.name} className={`h-full w-full ${className}`} />
}
