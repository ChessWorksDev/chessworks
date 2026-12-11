import { Chess, type Color, type Move } from 'chess.js'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AccountGate } from '../../components/account/AccountGate'
import { GameReview } from '../../components/review/GameReview'
import type { ReviewedMove } from '../../features/review/classify'
import { loadReview, saveReview } from '../../services/reviews'
import { supabase } from '../../services/supabase/client'
import { useAuth } from '../../stores/auth'

type Loaded = { history: Move[]; players: Record<Color, string>; you: Color; saved: ReviewedMove[] | null }

function ReviewGame({ gameId }: { gameId: string }) {
  const me = useAuth().user?.id
  const navigate = useNavigate()
  const [game, setGame] = useState<Loaded | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !me) return
    const db = supabase
    void (async () => {
      const { data: g } = await db.from('games').select('white_id, black_id, pgn, status').eq('id', gameId).maybeSingle()
      if (!g) return setError("This game wasn't found, or it isn't one of yours.")
      if (g.status !== 'completed') return setError('Only finished games can be reviewed.')
      const chess = new Chess()
      try {
        chess.loadPgn(g.pgn)
      } catch {
        return setError("This game's moves couldn't be read.")
      }
      const { data: people } = await db.from('profiles').select('id, username').in('id', [g.white_id, g.black_id])
      const nameOf = (id: string) => (people ?? []).find((p) => p.id === id)?.username ?? 'Deleted player'
      setGame({
        history: chess.history({ verbose: true }),
        players: { w: nameOf(g.white_id), b: nameOf(g.black_id) },
        you: g.white_id === me ? 'w' : 'b',
        saved: await loadReview(gameId),
      })
    })().catch(() => setError("Couldn't load this game. Try again in a moment."))
  }, [gameId, me])

  if (error) return <p role="alert">{error}</p>
  if (!game) return <p role="status">Loading the game…</p>
  return (
    <GameReview
      history={game.history}
      players={game.players}
      orientation={game.you}
      saved={game.saved ?? undefined}
      onComplete={(r) => void saveReview(gameId, game.history, r)}
      onClose={() => navigate('/history')}
      closeLabel="Back to history"
    />
  )
}

export function ReviewGamePage() {
  const { gameId = '' } = useParams()
  return (
    <AccountGate title="Game Review" description="Reviews of your online games are saved to your account.">
      <ReviewGame key={gameId} gameId={gameId} />
    </AccountGate>
  )
}
