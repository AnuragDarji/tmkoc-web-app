'use client'
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex overflow-x-auto border border-line sm:inline-flex" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={`min-h-11 shrink-0 flex-1 whitespace-nowrap px-5 text-[0.65rem] uppercase tracking-(--tracking-tight-label) transition-colors ${value === t.value ? 'bg-gold text-noir' : 'text-stone hover:bg-hover hover:text-ivory'}`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-2 opacity-70">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}
