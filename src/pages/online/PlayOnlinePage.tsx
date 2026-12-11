import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AccountGate } from '../../components/account/AccountGate'
import { RatedChoice } from '../../components/game/RatedChoice'
import { TimeControlPicker } from '../../components/game/TimeControlPicker'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { label as tcLabel, type TimeControl } from '../../features/chess/timeControls'
import { RoomsError } from '../../services/multiplayer/guestRooms'
import { onlineUrl, seek, unseek } from '../../services/multiplayer/online'
import { supabase } from '../../services/supabase/client'
import { useAuth } from '../../stores/auth'

const POLL_MS = 2500


/** Asks the server every few seconds until it pairs us; then opens the game. */
function Searching({ tc, rated, onCancel }: { tc: TimeControl; rated: boolean; onCancel: (message?: string) => void }) {
  const navigate = useNavigate()
  const [since, setSince] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [problem, setProblem] = useState('')
  const cancelled = useRef(false)

  useEffect(() => {
    cancelled.current = false
    let timer: ReturnType<typeof setTimeout>
    let inFlight: Promise<unknown> = Promise.resolve()
    const tick = async () => {
      try {
        const asking = seek(tc, rated)
        inFlight = asking
        const r = await asking
        if (cancelled.current) return
        setProblem('')
        if (r.gameId) return navigate(`/online/${r.gameId}`)
        if (r.waitingSince) setSince(r.waitingSince)
      } catch (e) {
        if (cancelled.current) return
        if (e instanceof RoomsError && e.status !== 0) return onCancel(e.message)
        setProblem('Connection lost. Still trying…')
      }
      timer = setTimeout(tick, POLL_MS)
    }
    void tick()
    const clock = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      cancelled.current = true
      clearTimeout(timer)
      clearInterval(clock)
      // After any seek still on its way, or that seek would put us back in the queue.
      void inFlight.catch(() => {}).then(() => unseek()).catch(() => {})
    }
  }, [tc, rated, navigate, onCancel])

  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <section className={`${cardClass} max-w-xl p-6`} aria-live="polite">
      <h2 className="text-lg font-bold">Finding an opponent…</h2>
      <p className="mt-2 text-ink-muted">
        {rated ? 'Rated' : 'Casual'} {tcLabel(tc)} · waiting {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </p>
      <p className="mt-1 text-sm text-ink-muted">You'll be paired with someone close to your rating. The longer you wait, the wider the search.</p>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {problem}
        </p>
      )}
      <button type="button" className={`${buttonClass('secondary')} mt-4`} onClick={() => onCancel()}>
        Cancel
      </button>
    </section>
  )
}

function OpenGameLink() {
  const userId = useAuth().user?.id
  const [gameId, setGameId] = useState<string | null>(null)
  useEffect(() => {
    if (!supabase || !userId) return
    void supabase
      .from('games')
      .select('id')
      .in('status', ['ready', 'active'])
      .limit(1)
      .then(({ data }) => setGameId((data?.[0] as { id: string } | undefined)?.id ?? null))
  }, [userId])
  if (!gameId) return null
  return (
    <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
      You have a game in progress.{' '}
      <Link to={`/online/${gameId}`} className="font-semibold underline">
        Back to your game
      </Link>
    </p>
  )
}

export function PlayOnlinePage() {
  const [tc, setTc] = useState<TimeControl | null>({ initialMs: 600_000, incrementMs: 0 })
  const [rated, setRated] = useState(true)
  const [searching, setSearching] = useState<{ tc: TimeControl; rated: boolean } | null>(null)
  const [message, setMessage] = useState('')
  const profile = useAuth().profile
  const stopSearching = useCallback((m?: string) => {
    setSearching(null)
    setMessage(m ?? '')
  }, [])

  return (
    <AccountGate title="Play Online" description="Get matched with a player close to your rating, for a rated or casual game.">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Play Online</h1>
        <p className="mt-1.5 text-ink-muted">
          Get matched with a player close to your rating{profile ? ` (${Math.round(profile.rating)})` : ''}. Want a particular opponent?{' '}
          <Link to="/friends" className="underline">
            Challenge a friend
          </Link>
          .
        </p>
      </header>
      {!onlineUrl ? (
        <p className={`${cardClass} max-w-xl p-6`}>Online play needs the ChessWorks game server, and this copy of the site isn't connected to one.</p>
      ) : searching ? (
        <Searching
          tc={searching.tc}
          rated={searching.rated}
          onCancel={stopSearching}
        />
      ) : (
        <>
          <OpenGameLink />
          <section className={`${cardClass} max-w-xl space-y-6 p-6`}>
            <TimeControlPicker value={tc} onChange={setTc} />
            <RatedChoice value={rated} onChange={setRated} />
            {message && (
              <p role="alert" className="text-sm text-red-700">
                {message}
              </p>
            )}
            <button type="button" className={`${buttonClass()} w-full`} disabled={!tc} onClick={() => tc && (setMessage(''), setSearching({ tc, rated }))}>
              Find an opponent
            </button>
          </section>
        </>
      )}
    </AccountGate>
  )
}
