import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export function SectionHeading({
  eyebrow,
  title,
  href,
  hrefLabel = 'View all',
  children,
}: {
  eyebrow?: string
  title: React.ReactNode
  href?: string
  hrefLabel?: string
  children?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-6 sm:mb-8">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h2 className="font-display text-[1.75rem] leading-[1.1] text-ivory sm:text-[2.25rem]">{title}</h2>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {children}
        {href && (
          <Link href={href} className="group hidden items-center gap-2 meta transition-colors hover:text-gold sm:inline-flex">
            {hrefLabel}
            <ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.25} />
          </Link>
        )}
      </div>
    </div>
  )
}

export function PageHeader({ eyebrow, title, intro, children }: { eyebrow: string; title: React.ReactNode; intro?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="page pb-10 pt-32 sm:pb-14 sm:pt-40">
      <p className="eyebrow mb-5">{eyebrow}</p>
      <h1 className="max-w-4xl font-display text-[2.6rem] leading-[1.02] text-ivory sm:text-[4rem] lg:text-[4.75rem]">{title}</h1>
      {intro && <div className="mt-6 max-w-2xl text-[0.95rem] leading-relaxed text-stone">{intro}</div>}
      {children}
      <div className="hairline mt-10 sm:mt-14" />
    </header>
  )
}
