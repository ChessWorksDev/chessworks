import { useEffect, useState } from 'react'
import { GameView } from '../../components/game/GameView'
import { TimeControlPicker } from '../../components/game/TimeControlPicker'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { LocalGame } from '../../features/chess/LocalGame'
import type { TimeControl } from '../../features/chess/timeControls'

const players = { w: 'White', b: 'Black' }

/** Pass-and-play: two people share one device. Nothing is sent to a server or saved. */
export function LocalGamePage() {
  const [timeControl, setTimeControl] = useState<TimeControl | null>({ initialMs: 600_000, incrementMs: 0 })
  const [game, setGame] = useState<LocalGame | null>(null)

  useEffect(() => () => game?.dispose(), [game])

  if (!game) {
    return (
      <>
        <PageHeader
          title="Play on this device"
          description="Two players take turns on one screen. Not rated, and nothing is saved after you leave."
        />
        <section className={`${cardClass} max-w-xl p-6`}>
          <TimeControlPicker value={timeControl} onChange={setTimeControl} />
          <button
            type="button"
            className={`${buttonClass('primary', 'lg')} mt-6 w-full`}
            disabled={!timeControl}
            onClick={() => timeControl && setGame(new LocalGame(timeControl, players))}
          >
            Start game
          </button>
        </section>
      </>
    )
  }

  return (
    <>
      <h1 className="sr-only">Game on this device</h1>
      <GameView
        key={game.id}
        game={game}
        humans="both"
        onRematch={() => setGame(new LocalGame(game.timeControl, players))}
        onNewGame={() => setGame(null)}
      />
    </>
  )
}
