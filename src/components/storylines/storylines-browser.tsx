'use client'
import { useState } from 'react'
import { useFavorites, useHydrated } from '@/hooks/use-local'
import { StorylineCard, type StorylineCardData } from './storyline-card'
import { EmptyState } from '@/components/ui/empty-state'

export function StorylinesBrowser({ storylines }: { storylines: StorylineCardData[] }) {
  const [tab, setTab] = useState<'all' | 'saved'>('all')
  const favorites = useFavorites()
  const hydrated = useHydrated()
  const list = tab === 'saved' && hydrated ? storylines.filter((s) => favorites.storylines.includes(s.slug)) : storylines
  return (
    <div className="page">
      <div className="mb-10 flex border border-line sm:inline-flex" role="tablist">
        {(['all', 'saved'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 flex-1 px-6 text-[0.65rem] uppercase tracking-(--tracking-tight-label) ${tab === t ? 'bg-gold text-noir' : 'text-stone hover:text-ivory'}`}
          >
            {t === 'all' ? `All storylines · ${storylines.length}` : `Saved · ${hydrated ? favorites.storylines.length : 0}`}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState title={tab === 'saved' ? 'No saved storylines' : 'No storylines yet'} body={tab === 'saved' ? 'Tap “Save storyline” on any arc to keep it here.' : 'Storylines are curated in data/storylines.json or with the admin CLI.'} />
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((s) => (
            <li key={s.slug}>
              <StorylineCard storyline={s} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
