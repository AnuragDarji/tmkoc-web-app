export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100))
  return (
    <div className={`h-[2px] w-full bg-ivory/15 ${className}`} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full bg-gold transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}
