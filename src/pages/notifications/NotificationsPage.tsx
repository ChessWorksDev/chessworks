import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AccountGate } from '../../components/account/AccountGate'
import { ChallengeCard } from '../../components/social/ChallengeCard'
import { Avatar } from '../../components/ui/Avatar'
import { PageHeader } from '../../components/ui/PageHeader'
import { cardClass } from '../../components/ui/styles'
import { social, unreadCount, useSocial, type Notification } from '../../stores/social'

const text: Record<Notification['kind'], string> = {
  friend_request: 'sent you a friend request.',
  friend_accepted: 'accepted your friend request.',
  challenge: 'challenged you to a game.',
  challenge_accepted: 'accepted your challenge.',
  challenge_declined: 'declined your challenge.',
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Notifications() {
  const s = useSocial()
  const unread = unreadCount(s)
  // Seen once this page shows them.
  useEffect(() => {
    if (unread) void social.markAllRead()
  }, [unread])

  return (
    <>
      <PageHeader title="Notifications" description="Friend requests, challenges and replies from the last 30 days." />
      <section className={`${cardClass} max-w-2xl p-2`}>
        {!s.loaded ? (
          <p role="status" className="p-4 text-ink-muted">
            Loading…
          </p>
        ) : s.notifications.length === 0 ? (
          <p className="p-4 text-ink-muted">Nothing yet. Friend requests and challenges will show up here.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {s.notifications.map((n) => {
              const actor = (n.actor_id && s.names[n.actor_id]) || { username: 'A player', avatar_url: null }
              const pending = n.kind === 'challenge' ? s.challenges.find((c) => c.id === n.challenge_id) : undefined
              return (
                <li key={n.id} className={`p-3 ${n.read_at ? '' : 'bg-brand-50/60'}`}>
                  {pending ? (
                    <ChallengeCard challenge={pending} />
                  ) : (
                    <div className="flex items-center gap-3">
                      <Avatar name={actor.username} avatar={actor.avatar_url} />
                      <p className="min-w-0 flex-1">
                        <span className="font-semibold">{actor.username}</span> {text[n.kind]}{' '}
                        {n.kind === 'friend_request' && (
                          <Link to="/friends" className="font-semibold text-brand-700 underline">
                            Answer
                          </Link>
                        )}
                        {n.kind === 'challenge_accepted' && n.game_id && (
                          <Link to={`/online/${n.game_id}`} className="font-semibold text-brand-700 underline">
                            Open the game
                          </Link>
                        )}
                        {n.kind === 'challenge' && <span className="text-ink-muted">(no longer open)</span>}
                      </p>
                    </div>
                  )}
                  <p className="mt-1 text-xs text-ink-muted">{when(n.created_at)}</p>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}

export function NotificationsPage() {
  return (
    <AccountGate title="Notifications" description="Friend requests, challenges and replies.">
      <Notifications />
    </AccountGate>
  )
}
