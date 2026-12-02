import Link from 'next/link'

/** Original wordmark: Bodoni capitals with an italic champagne sub-line. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="Gokuldham Noir — home" className="group flex flex-col items-center leading-none">
      <span className={`font-display uppercase text-ivory transition-colors group-hover:text-gold ${compact ? 'text-[1.05rem] tracking-[0.22em]' : 'text-[1.25rem] tracking-[0.26em] sm:text-[1.4rem]'}`}>
        Gokuldham
      </span>
      <span className="mt-1.5 flex items-center gap-2 font-display text-[0.72rem] italic tracking-[0.18em] text-gold">
        <span className="h-px w-5 bg-gold/50" aria-hidden />
        noir
        <span className="h-px w-5 bg-gold/50" aria-hidden />
      </span>
    </Link>
  )
}
