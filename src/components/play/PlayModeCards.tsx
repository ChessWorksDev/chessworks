import { Link } from 'react-router-dom'
import { Badge } from '../ui/Badge'
import { Icon, type IconName } from '../ui/Icon'
import { cardClass } from '../ui/styles'

type Mode = { key: string; to: string; title: string; icon: IconName; description: string; needsAccount: boolean; available: boolean }

const modes: Mode[] = [
  {
    key: 'bot',
    to: '/bots',
    title: 'Play a Bot',
    icon: 'bot',
    description: 'Stockfish-powered opponents from Beginner to Grandmaster, each with its own style.',
    needsAccount: false,
    available: true,
  },
  {
    key: 'friend',
    to: '/play/friend',
    title: 'Play a Friend',
    icon: 'friends',
    description: 'Create a private room, share the code, and play on any two devices.',
    needsAccount: false,
    available: true,
  },
  {
    key: 'online',
    to: '/play/online',
    title: 'Play Online',
    icon: 'globe',
    description: 'Get matched with players near your rating in rated or casual games.',
    needsAccount: true,
    available: true,
  },
]

/** The three ways to play. `order` lets each page put the most relevant mode first. */
export function PlayModeCards({ order = ['online', 'friend', 'bot'] }: { order?: string[] }) {
  const sorted = order.map((k) => modes.find((m) => m.key === k)!)
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {sorted.map((m) => (
        <Link
          key={m.key}
          to={m.to}
          className={`${cardClass} group flex flex-col p-5 transition hover:border-brand-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-600`}
        >
          <span className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name={m.icon} className="size-6" />
          </span>
          <h3 className="mt-4 text-lg font-bold">{m.title}</h3>
          <p className="mt-1 flex-1 text-sm text-ink-muted">{m.description}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {m.needsAccount ? <Badge>Account required</Badge> : <Badge tone="green">No account needed</Badge>}
            {m.available ? <Badge tone="green">Available now</Badge> : <Badge tone="amber">Coming soon</Badge>}
          </div>
        </Link>
      ))}
    </div>
  )
}
