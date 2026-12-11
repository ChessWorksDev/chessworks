import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { formatCode, FIRST_MOVE_MINUTES, normalizeCode, type RoomView } from '../../../supabase/functions/_shared/guestRooms.ts'
import { ColorChoice, type ColorPreference } from '../../components/game/ColorChoice'
import { GameView } from '../../components/game/GameView'
import { TimeControlPicker } from '../../components/game/TimeControlPicker'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { colorName } from '../../features/chess/rules'
import { label as tcLabel, type TimeControl } from '../../features/chess/timeControls'
import { RoomGame } from '../../features/multiplayer/RoomGame'
import { callRooms, RoomsError, roomsUrl, savedRoom, saveRoom, watchRoom } from '../../services/multiplayer/guestRooms'
import { useAuth, usePlayerName } from '../../stores/auth'

type View =
  | { kind: 'loading' }
  | { kind: 'setup'; message?: string }
  | { kind: 'waiting'; state: RoomView; code?: string }
  | { kind: 'game'; game: RoomGame }

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')

/** Turns a server state into what to show, forgetting rooms that are no longer playable. */
function viewFor(state: RoomView, code?: string): View {
  if (state.status === 'waiting') return { kind: 'waiting', state, code }
  if (state.status === 'expired') {
    saveRoom(null)
    return {
      kind: 'setup',
      message: state.players.w && state.players.b
        ? `The game was cancelled because White didn't move within ${FIRST_MOVE_MINUTES} minutes.`
        : 'That room expired before anyone joined.',
    }
  }
  return { kind: 'game', game: new RoomGame(state) }
}

function useCopy() {
  const [copied, setCopied] = useState('')
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(`${what} copied.`)
    } catch {
      setCopied('Copy failed: select the text and copy it yourself.')
    }
  }
  return { copied, copy }
}

function Waiting({ state, code, onCancel }: { state: RoomView; code?: string; onCancel: () => void }) {
  const { copied, copy } = useCopy()
  const link = code ? `${location.origin}${import.meta.env.BASE_URL}play/friend?code=${code}` : ''
  // Server time → this device's time, once (device clocks may be off).
  const [expires] = useState(() => new Date(Date.now() + (state.expiresAt - state.serverNow)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
  return (
    <>
      <PageHeader title="Waiting for your friend" description="Send them the code. The game starts as soon as they join." />
      <section className={`${cardClass} max-w-xl p-6`} aria-live="polite">
        <p className="text-sm font-semibold text-ink-muted">Room code</p>
        {code ? (
          <p className="mt-1 font-mono text-4xl font-bold tracking-widest" aria-label={`Room code ${[...code].join(' ')}`}>
            {formatCode(code)}
          </p>
        ) : (
          <p className="mt-1">The code was created on another tab. Cancel this room and make a new one.</p>
        )}
        {code && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={buttonClass('primary', 'sm')} onClick={() => copy('Code', formatCode(code))}>
              Copy code
            </button>
            <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => copy('Invite link', link)}>
              Copy invite link
            </button>
            {'share' in navigator && (
              <button
                type="button"
                className={buttonClass('secondary', 'sm')}
                onClick={() => navigator.share({ title: 'ChessWorks', text: `Play me on ChessWorks! Room code ${formatCode(code)}`, url: link }).catch(() => {})}
              >
                Share
              </button>
            )}
          </div>
        )}
        <p role="status" className="mt-2 min-h-5 text-sm text-ink-muted">
          {copied}
        </p>
        <p className="mt-2 text-sm">
          {tcLabel(state.timeControl)} · You play {colorName(state.you)} · Code works until {expires}
        </p>
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-muted">
          <span className="size-2 animate-pulse rounded-full bg-brand-600" aria-hidden="true" />
          Waiting for someone to join…
        </p>
        <button type="button" className={`${buttonClass('ghost', 'sm')} mt-4`} onClick={onCancel}>
          Cancel room
        </button>
      </section>
    </>
  )
}

function FriendGame({ game, connection, onLeave }: { game: RoomGame; connection: string; onLeave: () => void }) {
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot)
  useEffect(() => () => game.dispose(), [game])
  const firstMove =
    snap.status === 'ready' && snap.history.length === 0
      ? game.you === 'w'
        ? `Make the first move. The game is cancelled if White doesn't move within ${FIRST_MOVE_MINUTES} minutes.`
        : `Waiting for ${game.players.w} to make the first move…`
      : null
  const problem = connection || snap.error
  return (
    <>
      <h1 className="sr-only">
        Friend game: {game.players.w} vs {game.players.b}
      </h1>
      <GameView
        game={game}
        humans={game.you}
        onNewGame={onLeave}
        notice={
          problem ? (
            <span role="alert" className="text-red-700">
              {problem}
            </span>
          ) : (
            firstMove
          )
        }
      />
    </>
  )
}

function Setup({ notice, onRoom }: { notice?: string; onRoom: (view: View, code?: string) => void }) {
  const name = usePlayerName()
  const signedIn = useAuth().status === 'signedIn'
  const [params] = useSearchParams()
  const [timeControl, setTimeControl] = useState<TimeControl | null>({ initialMs: 600_000, incrementMs: 0 })
  const [color, setColor] = useState<ColorPreference>('random')
  const [code, setCode] = useState(() => formatCode(normalizeCode(params.get('code') ?? '')).replace(/-$/, ''))
  const [busy, setBusy] = useState<'create' | 'join' | null>(null)
  const [error, setError] = useState('')

  async function run(kind: 'create' | 'join', body: Record<string, unknown>) {
    setBusy(kind)
    setError('')
    try {
      const r = await callRooms(kind, { ...body, name })
      saveRoom({ roomId: r.state.roomId, code: r.code })
      onRoom(viewFor(r.state, r.code))
    } catch (e) {
      setError(message(e))
      setBusy(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Play a Friend"
        description={
          <>
            No account needed. You'll appear as <strong>{name}</strong>
            {!signedIn && (
              <>
                {' '}(
                <Link className="underline" to="/profile">
                  change
                </Link>
                )
              </>
            )}
            . Friend games aren't rated or saved to a profile.
          </>
        }
      />
      {(notice || error) && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {error || notice}
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <section className={`${cardClass} space-y-5 p-6`} aria-labelledby="create-room">
          <h2 id="create-room" className="text-lg font-bold">
            Create a room
          </h2>
          <TimeControlPicker value={timeControl} onChange={setTimeControl} />
          <ColorChoice value={color} onChange={setColor} />
          <button
            type="button"
            className={`${buttonClass('primary', 'lg')} w-full`}
            disabled={!timeControl || !!busy}
            onClick={() => timeControl && run('create', { ...timeControl, color })}
          >
            {busy === 'create' ? 'Creating…' : 'Create room'}
          </button>
        </section>

        <section className={`${cardClass} h-fit p-6`} aria-labelledby="join-room">
          <h2 id="join-room" className="text-lg font-bold">
            Join a room
          </h2>
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault()
              void run('join', { code })
            }}
          >
            <label htmlFor="room-code" className="text-sm font-semibold">
              Room code from your friend
            </label>
            <input
              id="room-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABCD-EFGH"
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              className="mt-1 h-12 w-full rounded-lg border border-gray-300 px-3 font-mono text-xl tracking-widest uppercase"
            />
            <button type="submit" className={`${buttonClass('secondary', 'lg')} mt-3 w-full`} disabled={normalizeCode(code).length !== 8 || !!busy}>
              {busy === 'join' ? 'Joining…' : 'Join game'}
            </button>
          </form>
        </section>
      </div>
    </>
  )
}

export function PlayFriendPage() {
  const [view, setView] = useState<View>(() => (roomsUrl && savedRoom() ? { kind: 'loading' } : { kind: 'setup' }))
  const [connection, setConnection] = useState('')
  const current = useRef(view)
  useEffect(() => {
    current.current = view
  }, [view])

  // Back to a room after a reload (same tab).
  useEffect(() => {
    const saved = savedRoom()
    if (!roomsUrl || !saved) return
    callRooms('state', { roomId: saved.roomId }).then(
      (r) => setView(viewFor(r.state, saved.code)),
      (e: unknown) => {
        if (!(e instanceof RoomsError) || e.status !== 0) saveRoom(null)
        setView({ kind: 'setup', message: e instanceof RoomsError && e.status === 0 ? e.message : undefined })
      },
    )
  }, [])

  const roomId = view.kind === 'waiting' ? view.state.roomId : view.kind === 'game' ? view.game.roomId : null
  const you = view.kind === 'waiting' ? view.state.you : view.kind === 'game' ? view.game.you : null

  useEffect(() => {
    if (!roomId || !you) return
    const watcher = watchRoom(
      roomId,
      you,
      (state) => {
        setConnection('')
        const v = current.current
        if (v.kind === 'game' && state.status !== 'expired') v.game.apply(state)
        else if (v.kind === 'waiting' && state.status === 'waiting') return
        else setView(viewFor(state, v.kind === 'waiting' ? v.code : undefined))
      },
      (e) => {
        if (e.status === 0) setConnection('Connection lost. Reconnecting…')
        else if ([401, 403, 404].includes(e.status)) {
          saveRoom(null)
          setView({ kind: 'setup', message: e.message })
        }
      },
    )
    return () => watcher.stop()
    // Re-subscribe only when the room changes, not on every state.
  }, [roomId, you])

  const leave = () => {
    saveRoom(null)
    setConnection('')
    setView({ kind: 'setup' })
  }

  if (!roomsUrl) {
    return (
      <>
        <PageHeader title="Play a Friend" />
        <section className={`${cardClass} max-w-xl p-6`}>
          <h2 className="text-lg font-bold">Friend rooms aren't switched on here yet</h2>
          <p className="mt-2 text-ink-muted">
            Playing on two devices needs the ChessWorks game server, and this copy of the site isn't connected to one. You can still{' '}
            <Link className="underline" to="/bots">
              play a bot
            </Link>{' '}
            or{' '}
            <Link className="underline" to="/play/local">
              play two players on this device
            </Link>
            .
          </p>
        </section>
      </>
    )
  }

  if (view.kind === 'loading') return <p className="text-ink-muted">Reconnecting to your game…</p>
  if (view.kind === 'waiting')
    return (
      <Waiting
        state={view.state}
        code={view.code}
        onCancel={() => {
          callRooms('cancel', { roomId: view.state.roomId }).catch(() => {})
          leave()
        }}
      />
    )
  if (view.kind === 'game') return <FriendGame key={view.game.id} game={view.game} connection={connection} onLeave={leave} />
  return <Setup notice={view.message} onRoom={setView} />
}
