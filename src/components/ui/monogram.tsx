import { getAvatar } from '@/utils/fan'

function initialsFor(label: string): string {
  const words = label
    .replace(/["“”()]/g, '')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !/^(?:Dr|Mr)\.?$/i.test(w))
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  return (words[0]?.[0] ?? label.charAt(0) ?? 'G').toUpperCase()
}

/** Original monogram avatar (no character likenesses). */
export function Monogram({ id, size = 40, className = '' }: { id?: string | null; size?: number; className?: string }) {
  const a = getAvatar(id)
  const monogram = initialsFor(a.label)
  return (
    <span
      title={a.label}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full border border-gold/60 bg-noir-2 font-display italic text-gold ${className}`}
      style={{ width: size, height: size, fontSize: size * (monogram.length > 1 ? 0.34 : 0.44) }}
    >
      <span className="absolute inset-[3px] rounded-full border border-line" aria-hidden />
      {monogram}
    </span>
  )
}

/** Larger initials plate for characters (used instead of unlicensed photos). */
export function CharacterPlate({ name, className = '' }: { name: string; className?: string }) {
  const initials = name
    .replace(/["“”()]/g, '')
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w) && !/^Dr\.?$/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
  return (
    <div className={`film-grain relative flex items-center justify-center bg-[radial-gradient(70%_70%_at_50%_35%,#231f19_0%,#0e0d0b_100%)] ${className}`}>
      <div className="absolute inset-[8%] border border-line" aria-hidden />
      <span className="font-display text-[clamp(3rem,9vw,5.5rem)] italic leading-none text-gold/85">{initials}</span>
    </div>
  )
}
