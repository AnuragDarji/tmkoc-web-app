'use client'
import { useState } from 'react'
import { getAvatar } from '@/utils/fan'

type AvatarProps = {
  /** Avatar id, e.g. "jethalal". Old monogram ids are mapped automatically. */
  id: string | undefined | null
  /** Width and height in px. */
  size?: number
  className?: string
  /** Set true for above-the-fold avatars (profile header) to skip lazy loading. */
  priority?: boolean
}

export function Avatar({ id, size = 48, className = '', priority = false }: AvatarProps) {
  const avatar = getAvatar(id)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = failedSrc === avatar.src

  const base = `shrink-0 rounded-full border border-line ${className}`

  if (failed) {
    return (
      <span
        role="img"
        aria-label={avatar.label}
        title={avatar.label}
        className={`${base} inline-flex items-center justify-center bg-hover font-display text-gold`}
        style={{ width: size, height: size, fontSize: size * 0.4 }}
      >
        {avatar.label.charAt(0).toUpperCase()}
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatar.src}
      alt={avatar.label}
      title={avatar.label}
      width={size}
      height={size}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setFailedSrc(avatar.src)}
      className={`${base} object-cover`}
      style={{ width: size, height: size }}
    />
  )
}