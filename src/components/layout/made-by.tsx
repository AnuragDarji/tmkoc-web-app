import { Sparkle } from 'lucide-react'

export function MadeBy({ name = 'Anurag', className = '' }: { name?: string; className?: string }) {
  return (
    <p
      className={`inline-flex items-center gap-3 font-sans text-[0.6rem] font-medium uppercase tracking-(--tracking-tight-label) text-muted ${className}`}
    >
      <span aria-hidden className="h-px w-6 bg-gold/50" />
      <span>Crafted by</span>
      <span className="inline-flex items-center gap-1.5 font-display text-sm normal-case italic tracking-normal text-gold">
        <Sparkle className="size-3" strokeWidth={1.25} aria-hidden />
        {name}
      </span>
      <span aria-hidden className="h-px w-6 bg-gold/50" />
    </p>
  )
}