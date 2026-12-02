'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Horizontal, scroll-snapping rail with elegant arrows (touch swipe on mobile). */
export function Carousel({ children, label, itemClassName = 'w-[78vw] sm:w-[44vw] lg:w-[30vw] xl:w-[23vw] 2xl:w-[20rem]' }: { children: React.ReactNode[]; label: string; itemClassName?: string }) {
  const ref = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    update()
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [update, children.length])

  const scroll = (dir: 1 | -1) => {
    const el = ref.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <div className="relative" role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="absolute -top-[4.25rem] right-0 hidden gap-2 sm:flex">
        <button type="button" className="btn-icon" onClick={() => scroll(-1)} disabled={edges.start} aria-label={`Scroll ${label} left`}>
          <ChevronLeft className="size-4" strokeWidth={1.25} />
        </button>
        <button type="button" className="btn-icon" onClick={() => scroll(1)} disabled={edges.end} aria-label={`Scroll ${label} right`}>
          <ChevronRight className="size-4" strokeWidth={1.25} />
        </button>
      </div>
      <ul
        ref={ref}
        onScroll={update}
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pb-4 pt-1 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:-mx-12 lg:scroll-px-12 lg:gap-6 lg:px-12"
      >
        {children.map((child, i) => (
          <li key={i} className={`shrink-0 snap-start ${itemClassName}`}>
            {child}
          </li>
        ))}
      </ul>
    </div>
  )
}
