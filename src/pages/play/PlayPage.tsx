import { Link } from 'react-router-dom'
import { PlayModeCards } from '../../components/play/PlayModeCards'
import { Badge } from '../../components/ui/Badge'
import { Icon } from '../../components/ui/Icon'
import { PageHeader } from '../../components/ui/PageHeader'
import { buttonClass, cardClass } from '../../components/ui/styles'
import { label, presets } from '../../features/chess/timeControls'

export function PlayPage() {
  return (
    <>
      <PageHeader title="Play" description="Choose how you want to play." />
      <PlayModeCards />

      <section className={`${cardClass} mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center`} aria-labelledby="local-play">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <Icon name="play" className="size-6" />
        </span>
        <div className="flex-1">
          <h2 id="local-play" className="text-lg font-bold">
            Play on this device
          </h2>
          <p className="text-sm text-ink-muted">Two players, one screen, full rules and clocks.</p>
          <div className="mt-2 flex gap-2">
            <Badge tone="green">No account needed</Badge>
            <Badge tone="green">Available now</Badge>
          </div>
        </div>
        <Link to="/play/local" className={buttonClass('primary')}>
          Start <Icon name="arrowRight" />
        </Link>
      </section>

      <section className={`${cardClass} mt-6 p-6`} aria-labelledby="time-controls">
        <h2 id="time-controls" className="text-lg font-bold">
          Time controls
        </h2>
        <p className="mt-1 text-sm text-ink-muted">Minutes per player + seconds added after each move.</p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[...presets.map((p) => ({ group: p.category, items: p.controls.map(label) })), { group: 'Custom', items: ['Your time + increment'] }].map(
            ({ group, items }) => (
              <div key={group}>
                <dt className="text-sm font-semibold">{group}</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {items.map((p) => (
                    <span key={p} className="rounded-md bg-gray-100 px-2 py-1 text-sm font-medium tabular-nums">
                      {p}
                    </span>
                  ))}
                </dd>
              </div>
            ),
          )}
        </dl>
      </section>
    </>
  )
}
