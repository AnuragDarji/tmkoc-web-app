
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bookmark,
  History,
  Menu,
  Search,
  UserRound,
  X,
} from 'lucide-react'

import { navLeft, navRight } from '@/config/site'
import { Wordmark } from './wordmark'
import { SearchOverlay } from './search-overlay'
import { useWatchlist } from '@/hooks/use-local'
import { MadeBy } from './made-by'

const RIGHT_ICONS = {
  '/watchlist': Bookmark,
  '/history': History,
  '/profile': UserRound,
} as const

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/'

  const roots: Record<string, string[]> = {
    '/episodes': ['/episodes', '/episode', '/watch'],
    '/storylines': ['/storylines', '/storyline'],
    '/characters': ['/characters', '/character'],
    '/profile': ['/profile', '/leaderboard'],
  }

  return (roots[href] ?? [href]).some(
    (r) => pathname === r || pathname.startsWith(`${r}/`)
  )
}

function NavLink({
  href,
  label,
  active,
  children,
  labelClassName = '',
}: {
  href: string
  label: string
  active: boolean
  children?: React.ReactNode
  labelClassName?: string
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex h-10 shrink-0 items-center gap-2 whitespace-nowrap font-sans text-[0.62rem] font-medium uppercase tracking-(--tracking-tight-label) transition-colors duration-300 ${
        active ? 'text-ivory' : 'text-stone hover:text-ivory'
      }`}
    >
      {children}

      <span className={`whitespace-nowrap ${labelClassName}`}>
        {label}
      </span>

      {active ? (
        <motion.span
          layoutId="nav-hairline"
          className="absolute inset-x-0 bottom-1 h-px bg-gold"
          transition={{
            type: 'spring',
            stiffness: 380,
            damping: 34,
          }}
        />
      ) : (
        <span className="absolute inset-x-0 bottom-1 h-px origin-left scale-x-0 bg-gold/60 transition-transform duration-500 ease-(--ease-noir) group-hover:scale-x-100" />
      )}
    </Link>
  )
}

export function SiteHeader() {
  const pathname = usePathname()

  const [scrolled, setScrolled] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastPath, setLastPath] = useState(pathname)

  const watchlist = useWatchlist()

  // Close overlays when navigating to another page.
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setDrawerOpen(false)
    setSearchOpen(false)
  }

  // Header scroll effect.
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24)
    }

    onScroll()

    window.addEventListener('scroll', onScroll, {
      passive: true,
    })

    return () => {
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  // Keyboard shortcut for search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement

      const typing =
        target.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)

      if (
        (e.key === '/' && !typing) ||
        (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))
      ) {
        e.preventDefault()
        setSearchOpen(true)
      }

      if (e.key === 'Escape') {
        setDrawerOpen(false)
        setSearchOpen(false)
      }
    }

    window.addEventListener('keydown', onKey)

    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Prevent background scrolling when overlays are open.
  useEffect(() => {
    document.documentElement.style.overflow =
      drawerOpen || searchOpen ? 'hidden' : ''

    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [drawerOpen, searchOpen])

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500 ${
          scrolled
            ? 'border-b border-line bg-noir/80 backdrop-blur-md'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div
          className={`page relative flex items-center justify-between transition-[height] duration-500 ease-(--ease-noir) ${
            scrolled ? 'h-16' : 'h-20'
          }`}
        >
          {/* Left Navigation */}
          <div className="flex min-w-0 flex-1 basis-0 items-center justify-start">
            <nav
              aria-label="Primary"
              className="hidden items-center gap-5 xl:flex 2xl:gap-7"
            >
              {navLeft.map((l) => (
                <NavLink
                  key={l.href}
                  href={l.href}
                  label={l.label}
                  active={isActive(pathname, l.href)}
                />
              ))}
            </nav>

            <button
              type="button"
              className="btn-icon -ml-3 border-transparent xl:hidden"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="size-5" strokeWidth={1.25} />
            </button>
          </div>

          {/* Center Wordmark */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Wordmark compact={scrolled} />
          </div>

          {/* Right Section */}
          <div className="flex min-w-0 flex-1 basis-0 items-center justify-end gap-3 2xl:gap-5">

            {/* Search */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group flex h-10 shrink-0 items-center gap-2 whitespace-nowrap font-sans text-[0.62rem] font-medium uppercase tracking-(--tracking-tight-label) text-stone transition-colors hover:text-ivory"
              aria-label="Search episodes"
            >
              <Search
                className="size-[0.95rem]"
                strokeWidth={1.25}
              />

              <span className="hidden min-[1700px]:inline">
                Search
              </span>

              <kbd className="hidden rounded-sm border border-line px-1.5 py-px font-sans text-[0.55rem] leading-4 tracking-normal text-muted min-[1700px]:inline">
                /
              </kbd>
            </button>

            {/* Made By - Desktop */}
            <div className="hidden shrink-0 2xl:block">
              <MadeBy />
            </div>

            <span
              aria-hidden
              className="hidden h-4 w-px shrink-0 bg-line xl:block"
            />

            {/* Collection Navigation */}
            <nav
              aria-label="Your collection"
              className="hidden items-center gap-5 xl:flex 2xl:gap-6"
            >
              {navRight.map((l) => {
                const Icon = RIGHT_ICONS[
                  l.href as keyof typeof RIGHT_ICONS
                ]

                if (!Icon) return null

                return (
                  <NavLink
                    key={l.href}
                    href={l.href}
                    label={l.label}
                    active={isActive(pathname, l.href)}
                    labelClassName="sr-only min-[1700px]:not-sr-only"
                  >
                    <span
                      className="relative shrink-0"
                      title={l.label}
                    >
                      <Icon
                        className="size-[0.95rem]"
                        strokeWidth={1.25}
                      />

                      {l.href === '/watchlist' &&
                        watchlist.length > 0 && (
                          <span className="absolute -right-2 -top-1.5 min-w-3.5 rounded-full bg-gold px-1 text-center text-[0.55rem] leading-3.5 tracking-normal text-noir">
                            {watchlist.length > 99
                              ? '99+'
                              : watchlist.length}
                          </span>
                        )}
                    </span>
                  </NavLink>
                )
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            className="fixed inset-0 z-[60] xl:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* Backdrop */}
            <button
              className="absolute inset-0 bg-noir/70 backdrop-blur-sm"
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
            />

            {/* Drawer */}
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute inset-y-0 left-0 flex w-[min(86vw,380px)] flex-col border-r border-line bg-noir-2"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{
                duration: 0.45,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {/* Drawer Header */}
              <div className="flex h-20 items-center justify-between px-6">
                <Wordmark compact />

                <button
                  className="btn-icon border-transparent"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X
                    className="size-5"
                    strokeWidth={1.25}
                  />
                </button>
              </div>

              <div className="hairline" />

              {/* Drawer Navigation */}
              <nav
                className="flex flex-1 flex-col overflow-y-auto px-6 py-8"
                aria-label="Mobile"
              >
                <p className="eyebrow mb-4">
                  Explore
                </p>

                {navLeft.map((l, i) => (
                  <motion.div
                    key={l.href}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      delay: 0.08 + i * 0.05,
                    }}
                  >
                    <Link
                      href={l.href}
                      className={`flex min-h-12 items-center justify-between border-b border-line font-display text-2xl ${
                        isActive(pathname, l.href)
                          ? 'italic text-gold'
                          : 'text-ivory'
                      }`}
                    >
                      {l.label}
                    </Link>
                  </motion.div>
                ))}

                <p className="eyebrow mb-4 mt-10">
                  Your collection
                </p>

                {[...navRight, {
                  href: '/leaderboard',
                  label: 'Leaderboard',
                }].map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={`flex min-h-12 items-center justify-between border-b border-line font-sans text-xs uppercase tracking-(--tracking-tight-label) ${
                      isActive(pathname, l.href)
                        ? 'text-gold'
                        : 'text-stone'
                    }`}
                  >
                    {l.label}

                    {l.href === '/watchlist' &&
                      watchlist.length > 0 && (
                        <span className="text-gold">
                          {watchlist.length}
                        </span>
                      )}
                  </Link>
                ))}
              </nav>

              {/* Drawer Footer */}
              <div className="hairline" />

              <div className="flex justify-center px-6 py-5">
                <MadeBy />
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search Overlay */}
      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
    </>
  )
}
