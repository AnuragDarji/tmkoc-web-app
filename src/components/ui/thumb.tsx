import Image from 'next/image'
import { padEpisode, youtubeThumb } from '@/utils/format'

interface ThumbProps {
  episodeNumber: number
  thumbnailUrl?: string
  videoId?: string
  alt: string
  sizes?: string
  priority?: boolean
  className?: string
  imageClassName?: string
  /** Use the YouTube max-resolution still when no stored thumbnail exists. */
  hires?: boolean
  /** Hide the placeholder numeral (e.g. behind hero text). */
  bare?: boolean
}

/**
 * Episode still (YouTube thumbnail via next/image) with a subtle black vignette.
 * Without a thumbnail, renders an editorial "No. 0042" plate instead of a broken image.
 */
export function Thumb({ episodeNumber, thumbnailUrl, videoId, alt, sizes, priority, className = '', imageClassName = '', hires, bare }: ThumbProps) {
  const src = thumbnailUrl || (videoId ? youtubeThumb(videoId, hires ? 'maxres' : 'hq') : '')
  return (
    <div className={`vignette relative overflow-hidden bg-noir-2 ${className}`}>
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes ?? '(max-width: 640px) 80vw, (max-width: 1024px) 40vw, 22vw'}
          priority={priority}
          className={`object-cover ${imageClassName}`}
        />
      ) : (
        <Plate episodeNumber={episodeNumber} className={imageClassName} bare={bare} />
      )}
    </div>
  )
}

export function Plate({ episodeNumber, className = '', bare = false }: { episodeNumber: number; className?: string; bare?: boolean }) {
  return (
    <div
      aria-hidden
      className={`film-grain absolute inset-0 flex items-center justify-center bg-[radial-gradient(80%_70%_at_50%_40%,#221e18_0%,#0e0d0b_100%)] [container-type:inline-size] ${className}`}
    >
      {!bare && (
        <>
          <div className="absolute inset-[7%] border border-line" />
          <div className="text-center">
            <div className="font-sans text-[max(0.5rem,2.4cqw)] uppercase tracking-(--tracking-wide-label) text-muted">Episode</div>
            <div className="mt-[1cqw] whitespace-nowrap font-display text-[13cqw] italic leading-none text-gold/80">No.&nbsp;{padEpisode(episodeNumber)}</div>
          </div>
        </>
      )}
    </div>
  )
}
