import type { Color } from 'chess.js'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FIRST_MOVE_SECONDS, gameTopic, type OnlineState, type OnlineView } from '../../../supabase/functions/_shared/online.ts'
import { AccountGate } from '../../components/account/AccountGate'
import { GameView } from '../../components/game/GameView'
import { Avatar } from '../../components/ui/Avatar'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { label as tcLabel } from '../../features/chess/timeControls'
import { RoomGame } from '../../features/multiplayer/RoomGame'
import { RoomsError, watchRoom } from '../../services/multiplayer/guestRooms'
import { callOnline } from '../../services/multiplayer/online'
import { saveReview } from '../../services/reviews'

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')

function OnlineGame({ game, initial }: { game: RoomGame; initial: OnlineView }) {
  const snap = useSyncExternalStore(game.subscribe, game.getSnapshot)
  const navigate = useNavigate()
  const [state, setState] = useState<OnlineState>(initial)
  const [connection, setConnection] = useState('')
  const you = game.you

  useEffect(() => {
    const watcher = watchRoom<OnlineState>(
      game.roomId,
      you,
      (s) => {
        setConnection('')
        game.apply(s)
        setState((prev) => (s.version >= prev.version ? s : prev))
      },
      (e) => setConnection(e.status === 0 ? 'Connection lost. Reconnecting…' : e.message),
      callOnline,
      gameTopic(game.roomId),
    )
    return () => {
      watcher.stop()
      game.dispose()
    }
  }, [game, you])

  const over = snap.outcome !== null || snap.status === 'aborted'
  const meta = (c: Color) => {
    const a = state.accounts[c]
    const after = state.ratingAfter[c]
    return { avatar: <Avatar name={a.username} avatar={a.avatar} />, rating: after === null ? String(a.rating) : `${after}, ${signed(after - a.rating)}` }
  }
  const firstMove =
    !over && snap.history.length < 2
      ? snap.turn === you
        ? `Your move. The game is aborted if you don't move within ${FIRST_MOVE_SECONDS} seconds.`
        : `Waiting for ${state.players[snap.turn]} to move…`
      : null
  const problem = connection || snap.error
  const myAfter = state.ratingAfter[you]

  return (
    <>
      <h1 className="sr-only">
        {state.rated ? 'Rated' : 'Casual'} game: {state.players.w} vs {state.players.b}
      </h1>
      <p className="mb-3 text-sm text-ink-muted">
        {state.rated ? 'Rated' : 'Casual'} · {tcLabel(state.timeControl)}
      </p>
      {snap.status === 'aborted' && (
        <section role="status" className={`${cardClass} mb-4 p-4`}>
          <p className="font-semibold">Game aborted</p>
          <p className="text-sm text-ink-muted">It ended before both players moved, so it has no result and doesn't count.</p>
          <Link to="/play/online" className={`${buttonClass('primary', 'sm')} mt-3`}>
            Find another game
          </Link>
        </section>
      )}
      {snap.outcome && myAfter !== null && (
        <p role="status" className="mb-4 rounded-lg bg-brand-50 p-3 text-sm font-semibold text-brand-800">
          Your rating: {state.accounts[you].rating} → {myAfter} ({signed(myAfter - state.accounts[you].rating)})
        </p>
      )}
      <GameView
        game={game}
        humans={you}
        rated={state.rated}
        onReviewed={(r) => void saveReview(game.roomId, game.getSnapshot().history, r)}
        onNewGame={() => navigate('/play/online')}
        meta={{ w: meta('w'), b: meta('b') }}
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
      {!over && snap.history.length < 2 && (
        <button type="button" className={`${buttonClass('secondary', 'sm')} mt-4`} onClick={() =>
            void callOnline('abort', { roomId: game.roomId }).then(
              (r) => game.apply(r.state),
              (e: unknown) => e instanceof RoomsError && e.state && game.apply(e.state, e.message),
            )
          }
        >
          Abort game
        </button>
      )}
    </>
  )
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'game'; game: RoomGame; state: OnlineView }

function LoadGame({ gameId }: { gameId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  useEffect(() => {
    let live = true
    callOnline('state', { roomId: gameId }).then(
      (r) => live && setLoad({ kind: 'game', game: new RoomGame(r.state, callOnline), state: r.state as OnlineView }),
      (e: unknown) => live && setLoad({ kind: 'error', message: e instanceof RoomsError ? e.message : 'Could not load this game.' }),
    )
    return () => {
      live = false
    }
  }, [gameId])

  if (load.kind === 'loading') return <p role="status">Loading the game…</p>
  if (load.kind === 'error')
    return (
      <section className={`${cardClass} max-w-xl p-6`}>
        <h1 className="text-lg font-bold">Can't open this game</h1>
        <p className="mt-2 text-ink-muted">{load.message}</p>
        <Link to="/play/online" className={`${buttonClass()} mt-4`}>
          Play online
        </Link>
      </section>
    )
  return <OnlineGame key={gameId} game={load.game} initial={load.state} />
}

export function OnlineGamePage() {
  const { gameId = '' } = useParams()
  return (
    <AccountGate title="Online game" description="Games between accounts.">
      <LoadGame key={gameId} gameId={gameId} />
    </AccountGate>
  )
}
