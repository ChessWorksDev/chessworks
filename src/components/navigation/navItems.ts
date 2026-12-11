import type { IconName } from '../ui/Icon'

export type NavItem = { to: string; label: string; icon: IconName }

export const primaryNav: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/play', label: 'Play', icon: 'play' },
  { to: '/bots', label: 'Play Bots', icon: 'bot' },
  { to: '/friends', label: 'Friends', icon: 'friends' },
  { to: '/tournaments', label: 'Tournaments', icon: 'trophy' },
  { to: '/leaderboard', label: 'Leaderboard', icon: 'leaderboard' },
  { to: '/profile', label: 'Profile', icon: 'user' },
]

export const secondaryNav: NavItem[] = [
  { to: '/history', label: 'Game History', icon: 'history' },
  { to: '/review', label: 'Game Review', icon: 'review' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
  { to: '/notifications', label: 'Notifications', icon: 'bell' },
]
