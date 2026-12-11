import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { ChallengeAlerts } from '../social/ChallengeAlerts'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { OfflineNotice } from '../ui/OfflineNotice'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { buttonClass } from '../ui/styles'
import { Sidebar } from './Sidebar'

export function AppShell() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const close = () => setOpen(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="min-h-screen md:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 md:hidden">
        <Link to="/" aria-label="ChessWorks home">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={buttonClass('ghost', 'sm')}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="sidebar"
        >
          <Icon name="menu" className="size-6" />
        </button>
      </header>

      {open && <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={close} aria-hidden="true" />}

      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 border-r border-gray-200 bg-white motion-safe:transition-[transform,visibility] motion-safe:duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full max-md:invisible'
        }`}
      >
        <Sidebar onNavigate={close} onClose={close} />
      </aside>

      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl">
          <OfflineNotice />
          <ChallengeAlerts />
          {/* Keyed by path so moving to another page clears a crash. */}
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}
