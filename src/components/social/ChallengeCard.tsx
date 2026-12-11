import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { label as tcLabel } from '../../features/chess/timeControls'
import { acceptChallenge, cancelChallenge, declineChallenge } from '../../services/multiplayer/online'
import { useAuth } from '../../stores/auth'
import { social, useSocial, type Challenge } from '../../stores/social'
import { Avatar } from '../ui/Avatar'
import { buttonClass } from '../ui/styles'

/** "10+0 rated · you play Black" from the viewer's side. */
function describeChallenge(c: Challenge, incoming: boolean) {
  const mine = incoming ? (c.color === 'w' ? 'b' : c.color === 'b' ? 'w' : 'random') : c.color
  const side = mine === 'random' ? 'random colors' : `you play ${mine === 'w' ? 'White' : 'Black'}`
  return `${tcLabel({ initialMs: c.initial_ms, incrementMs: c.increment_ms })} ${c.rated ? 'rated' : 'casual'} · ${side}`
}

/** A pending challenge with Accept / Decline (received) or Cancel (sent). */
export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const me = useAuth().user?.id
  const { names } = useSocial()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const incoming = challenge.to_id === me
  const other = names[incoming ? challenge.from_id : challenge.to_id] ?? { username: 'A friend', avatar_url: null }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setBusy(false)
      void social.refresh()
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar name={other.username} avatar={other.avatar_url} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{incoming ? `${other.username} challenges you` : `Waiting for ${other.username}…`}</p>
        <p className="text-sm text-ink-muted">{describeChallenge(challenge, incoming)}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
      {incoming ? (
        <div className="flex gap-2">
          <button
            type="button"
            className={buttonClass('primary', 'sm')}
            disabled={busy}
            onClick={() => void run(async () => navigate(`/online/${(await acceptChallenge(challenge.id)).gameId}`))}
          >
            Accept
          </button>
          <button type="button" className={buttonClass('secondary', 'sm')} disabled={busy} onClick={() => void run(() => declineChallenge(challenge.id))}>
            Decline
          </button>
        </div>
      ) : (
        <button type="button" className={buttonClass('secondary', 'sm')} disabled={busy} onClick={() => void run(() => cancelChallenge(challenge.id))}>
          Cancel
        </button>
      )}
    </div>
  )
}
