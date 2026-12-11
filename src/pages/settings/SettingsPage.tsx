import { Link } from 'react-router-dom'
import { Chessboard } from '../../components/chessboard/Chessboard'
import { Badge } from '../../components/ui/Badge'
import { PageHeader } from '../../components/ui/PageHeader'
import { cardClass } from '../../components/ui/styles'
import { isSupabaseConfigured } from '../../services/supabase/client'
import { playSound } from '../../services/sound'
import { boardThemes, pieceSets, updateSettings, useSettings, type BoardTheme, type PieceSet, type Settings } from '../../stores/settings'

const toggles: { key: keyof Pick<Settings, 'darkMode' | 'sound' | 'showLegalMoves' | 'highlightLastMove' | 'showCoordinates'>; label: string }[] = [
  { key: 'darkMode', label: 'Dark mode' },
  { key: 'sound', label: 'Sound effects' },
  { key: 'showLegalMoves', label: 'Show legal moves' },
  { key: 'highlightLastMove', label: 'Highlight last move' },
  { key: 'showCoordinates', label: 'Show coordinates' },
]

export function SettingsPage() {
  const settings = useSettings()

  return (
    <>
      <PageHeader title="Settings" description="Saved in this browser." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={`${cardClass} p-6`} aria-labelledby="board-settings">
          <h2 id="board-settings" className="text-lg font-bold">
            Display, board and pieces
          </h2>

          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">Board theme</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(boardThemes) as BoardTheme[]).map((key) => {
                const t = boardThemes[key]
                const active = settings.boardTheme === key
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateSettings({ boardTheme: key })}
                    className={`rounded-lg border p-2 text-sm font-medium ${active ? 'border-brand-700 ring-2 ring-brand-200' : 'border-gray-300 hover:bg-gray-50'}`}
                  >
                    <span className="mb-1.5 grid h-8 grid-cols-4 overflow-hidden rounded" aria-hidden="true">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} style={{ background: i % 2 ? t.dark : t.light }} />
                      ))}
                    </span>
                    {t.name}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Piece set</legend>
            <div className="mt-2 flex gap-2">
              {(Object.keys(pieceSets) as PieceSet[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={settings.pieceSet === key}
                  onClick={() => updateSettings({ pieceSet: key })}
                  className={`h-10 rounded-lg border px-4 text-sm font-medium ${
                    settings.pieceSet === key ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {pieceSets[key]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Display and gameplay</legend>
            <div className="mt-2 divide-y divide-gray-100">
              {toggles.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer items-center justify-between py-2.5">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={settings[key]}
                    onChange={(e) => {
                      updateSettings({ [key]: e.target.checked })
                      if (key === 'sound' && e.target.checked) playSound('move')
                    }}
                    className="size-5 accent-brand-700"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <div className="space-y-6">
          <section className={`${cardClass} p-4`} aria-label="Preview">
            <p className="mb-2 text-sm font-semibold">Preview</p>
            <div aria-hidden="true">
              <Chessboard
                fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5"
                lastMove={{ from: 'g8', to: 'f6' }}
              />
            </div>
          </section>

          <section className={`${cardClass} p-6`}>
            <h2 className="text-lg font-bold">Display name</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Change your guest name on your{' '}
              <Link to="/profile" className="font-medium text-brand-700 underline">
                profile
              </Link>
              .
            </p>

            <h2 className="mt-6 text-lg font-bold">Online services</h2>
            <p className="mt-1 flex items-center gap-2 text-sm text-ink-muted">
              {isSupabaseConfigured ? <Badge tone="green">Configured</Badge> : <Badge>Not configured</Badge>}
              {isSupabaseConfigured ? 'This site has its online-service settings.' : 'Online play needs this site to be connected to its server.'}
            </p>
          </section>
        </div>
      </div>
    </>
  )
}
