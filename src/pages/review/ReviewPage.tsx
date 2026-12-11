import { useState } from 'react'
import { Link } from 'react-router-dom'
import { GameReview } from '../../components/review/GameReview'
import { PageHeader } from '../../components/ui/PageHeader'
import { inputClass } from '../../components/ui/Field'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { parsePgn, type ParsedGame } from '../../features/review/pgn'

/** Game Review: paste any game's PGN to analyse it. Account games are reviewed (and saved) from Game History. */
export function ReviewPage() {
  const [pgn, setPgn] = useState('')
  const [error, setError] = useState('')
  const [game, setGame] = useState<ParsedGame | null>(null)

  if (game)
    return (
      <GameReview
        history={game.history}
        players={game.players}
        orientation="w"
        onClose={() => setGame(null)}
        closeLabel="Review another game"
      />
    )

  return (
    <>
      <PageHeader
        title="Game Review"
        description="Stockfish rates every move, with accuracy, an evaluation graph and the engine's best lines."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          className={`${cardClass} space-y-3 p-6`}
          onSubmit={(e) => {
            e.preventDefault()
            const result = parsePgn(pgn)
            if (typeof result === 'string') setError(result)
            else setGame(result)
          }}
        >
          <h2 className="text-lg font-bold">Review a PGN</h2>
          <label className="block text-sm font-semibold" htmlFor="pgn">
            Paste a game in PGN format
          </label>
          <textarea
            id="pgn"
            rows={8}
            value={pgn}
            onChange={(e) => {
              setPgn(e.target.value)
              setError('')
            }}
            className={`${inputClass} h-auto font-mono text-sm`}
            placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6"
            aria-describedby={error ? 'pgn-error' : undefined}
          />
          {error && (
            <p id="pgn-error" role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button type="submit" className={buttonClass('primary')} disabled={!pgn.trim()}>
            Review game
          </button>
        </form>
        <section className={`${cardClass} space-y-3 p-6`}>
          <h2 className="text-lg font-bold">Your games</h2>
          <p className="text-ink-muted">
            Every finished game has a <strong>Review game</strong> button. The analysis runs in your browser, so nothing is uploaded for a
            guest game.
          </p>
          <p className="text-ink-muted">
            With an account, your online game reviews are saved, so they open instantly next time. Find them in{' '}
            <Link to="/history" className="font-semibold text-brand-700 underline">
              Game History
            </Link>
            .
          </p>
        </section>
      </div>
    </>
  )
}
