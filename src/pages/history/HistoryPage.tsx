import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AccountGate } from '../../components/account/AccountGate'
import { Avatar } from '../../components/ui/Avatar'
import { PageHeader } from '../../components/ui/PageHeader'
import { cardClass } from '../../components/ui/styles'
import { label as tcLabel } from '../../features/chess/timeControls'
import { supabase } from '../../services/supabase/client'
import { useAuth } from '../../stores/auth'

type GameRow = {
  id: string
  white_id: string
  black_id: string
  rated: boolean
  status: 'completed' | 'aborted'
  result: string | null
  initial_ms: number
  increment_ms: number
  white_rating: number
  black_rating: number
  white_rating_after: number | null
  black_rating_after: number | null
  created_at: string
}
type Entry = GameRow & { opponent: { username: string; avatar_url: string | null } }

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')

function History() {
  const me = useAuth().user?.id
  const [games, setGames] = useState<Entry[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !me) return
    const db = supabase
    void (async () => {
      const { data, error } = await db
        .from('games')
        .select(
          'id, white_id, black_id, rated, status, result, initial_ms, increment_ms, white_rating, black_rating, white_rating_after, black_rating_after, created_at',
        )
        .in('status', ['completed', 'aborted'])
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) return setError("Couldn't load your games. Try again in a moment.")
      const rows = (data ?? []) as GameRow[]
      const ids = [...new Set(rows.map((g) => (g.white_id === me ? g.black_id : g.white_id)))]
      const { data: people } = ids.length ? await db.from('profiles').select('id, username, avatar_url').in('id', ids) : { data: [] }
      const byId = new Map(((people ?? []) as { id: string; username: string; avatar_url: string | null }[]).map((p) => [p.id, p]))
      setGames(
        rows.map((g) => ({
          ...g,
          opponent: byId.get(g.white_id === me ? g.black_id : g.white_id) ?? { username: 'Deleted player', avatar_url: null },
        })),
      )
    })()
  }, [me])

  if (error) return <p role="alert">{error}</p>
  if (!games) return <p role="status">Loading your games…</p>
  if (!games.length)
    return (
      <p className={`${cardClass} max-w-xl p-6 text-ink-muted`}>
        No finished online games yet.{' '}
        <Link to="/play/online" className="font-semibold text-brand-700 underline">
          Play online
        </Link>{' '}
        or challenge a friend. Bot and friend-room games aren't saved here.
      </p>
    )

  return (
    <div className={`${cardClass} overflow-x-auto`}>
      <table className="w-full text-left text-sm md:min-w-[40rem]">
        <thead className="border-b border-gray-200 text-xs uppercase tracking-wide text-ink-muted">
          <tr>
            <th className="p-3">Opponent</th>
            <th className="p-3">Result</th>
            <th className="hidden p-3 sm:table-cell">Rating change</th>
            <th className="hidden p-3 md:table-cell">Game</th>
            <th className="hidden p-3 md:table-cell">Date</th>
            <th className="p-3">
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {games.map((g) => {
            const white = g.white_id === me
            const [mine, theirs] = white ? [g.white_rating, g.black_rating] : [g.black_rating, g.white_rating]
            const after = white ? g.white_rating_after : g.black_rating_after
            const result =
              g.status === 'aborted' ? 'Aborted' : g.result === '1/2-1/2' ? 'Draw' : (g.result === '1-0') === white ? 'Win' : 'Loss'
            return (
              <tr key={g.id}>
                <td className="p-3">
                  <span className="flex items-center gap-2">
                    <Avatar name={g.opponent.username} avatar={g.opponent.avatar_url} className="size-7" />
                    <span>
                      <span className="font-semibold">{g.opponent.username}</span> <span className="text-ink-muted">({theirs})</span>
                    </span>
                  </span>
                </td>
                <td className={`p-3 font-semibold ${result === 'Win' ? 'text-brand-700' : result === 'Loss' ? 'text-red-700' : ''}`}>
                  {result}
                </td>
                <td className="hidden p-3 tabular-nums sm:table-cell">{after === null ? '–' : `${signed(after - mine)} (${after})`}</td>
                <td className="hidden p-3 md:table-cell">
                  {tcLabel({ initialMs: g.initial_ms, incrementMs: g.increment_ms })} {g.rated ? 'rated' : 'casual'}
                </td>
                <td className="hidden p-3 whitespace-nowrap md:table-cell">{new Date(g.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</td>
                <td className="space-x-3 p-3 whitespace-nowrap">
                  <Link to={`/online/${g.id}`} className="font-semibold text-brand-700 underline">
                    Open
                  </Link>
                  {g.status === 'completed' && (
                    <Link to={`/review/${g.id}`} className="font-semibold text-brand-700 underline">
                      Review
                    </Link>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function HistoryPage() {
  return (
    <AccountGate title="Game History" description="Every online game you finish, saved to your account.">
      <PageHeader title="Game History" description="Your last 50 online games. Open one to replay it, or review it with Stockfish." />
      <History />
    </AccountGate>
  )
}
