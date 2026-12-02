import Link from 'next/link'

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string
  body?: React.ReactNode
  action?: { href: string; label: string }
  icon?: React.ReactNode
}) {
  return (
    <div className="relative flex flex-col items-center border border-line px-6 py-20 text-center sm:py-28">
      <div className="absolute inset-3 border border-line/50" aria-hidden />
      {icon && <div className="mb-6 text-gold/70">{icon}</div>}
      <h3 className="font-display text-3xl italic text-ivory">{title}</h3>
      {body && <p className="mt-4 max-w-md text-sm leading-relaxed text-stone">{body}</p>}
      {action && (
        <Link href={action.href} className="btn btn-outline relative mt-8">
          {action.label}
        </Link>
      )}
    </div>
  )
}
