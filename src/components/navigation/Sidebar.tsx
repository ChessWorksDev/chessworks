import { Link, NavLink } from 'react-router-dom'
import { auth, useAuth } from '../../stores/auth'
import { useGuestName } from '../../stores/guestIdentity'
import { unreadCount, useSocial } from '../../stores/social'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { buttonClass } from '../ui/styles'
import { primaryNav, secondaryNav, type NavItem } from './navItems'

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const s = useSocial()
  const me = useAuth().user?.id
  // Things waiting for the player: unread notifications; friend requests and challenges to answer.
  const counts: Record<string, number> = {
    '/notifications': unreadCount(s),
    '/friends': s.people.filter((p) => p.relation === 'incoming').length + s.challenges.filter((c) => c.to_id === me).length,
  }
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label, icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-brand-50 text-brand-800' : 'text-ink-muted hover:bg-gray-100 hover:text-ink'
              }`
            }
          >
            <Icon name={icon} />
            {label}
            {counts[to] > 0 && (
              <span className="ml-auto rounded-full bg-brand-700 px-2 text-xs font-semibold text-white">
                {counts[to]}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

export function Sidebar({ onNavigate, onClose }: { onNavigate: () => void; onClose: () => void }) {
  const guestName = useGuestName()
  const { status, profile } = useAuth()
  const signedIn = status === 'signedIn'
  const name = profile?.username ?? (signedIn ? 'Your account' : guestName)

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-4">
        <Link to="/" onClick={onNavigate} aria-label="ChessWorks home">
          <Logo />
        </Link>
        <button type="button" onClick={onClose} className={`${buttonClass('ghost', 'sm')} md:hidden`} aria-label="Close menu">
          <Icon name="close" />
        </button>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-2">
        <NavList items={primaryNav} onNavigate={onNavigate} />
        <h2 className="mt-6 mb-1.5 px-3 text-xs font-semibold uppercase tracking-wide text-gray-400">More</h2>
        <NavList items={secondaryNav} onNavigate={onNavigate} />
      </nav>

      <div className="border-t border-gray-200 p-4">
        <Link to="/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-lg p-1 hover:bg-gray-50">
          <Avatar name={name} avatar={profile?.avatar_url} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block text-xs text-ink-muted">
              {profile ? `Rating ${Math.round(profile.rating)}` : signedIn ? 'Signed in' : 'Guest player'}
            </span>
          </span>
        </Link>
        {signedIn ? (
          <button type="button" onClick={() => void auth.signOut().catch(() => {})} className={`${buttonClass('secondary', 'sm')} mt-3 w-full`}>
            Log out
          </button>
        ) : (
          status !== 'loading' && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link to="/login" onClick={onNavigate} className={buttonClass('secondary', 'sm')}>
                Log in
              </Link>
              <Link to="/signup" onClick={onNavigate} className={buttonClass('primary', 'sm')}>
                Sign up
              </Link>
            </div>
          )
        )}
      </div>
    </div>
  )
}
