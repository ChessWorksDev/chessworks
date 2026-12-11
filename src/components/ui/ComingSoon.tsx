import { Link } from 'react-router-dom'
import { Badge } from './Badge'
import { Icon, type IconName } from './Icon'
import { PageHeader } from './PageHeader'
import { buttonClass, cardClass } from './styles'

export type Access = 'guest' | 'account' | 'public'

const accessNote: Record<Access, string> = {
  guest: 'No account needed: guests will be able to use this.',
  account: 'Needs a free ChessWorks account.',
  public: 'Anyone will be able to view this.',
}

type Props = {
  title: string
  icon: IconName
  description: string
  planned: string[]
  access?: Access
}

/** Honest placeholder for a feature that is not built yet. Never shows fake data. */
export function ComingSoon({ title, icon, description, planned, access }: Props) {
  return (
    <>
      <PageHeader title={title} />
      <section className={`${cardClass} p-6 sm:p-8`}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <Icon name={icon} className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <Badge tone="amber">Coming soon</Badge>
            <p className="mt-3 text-lg">{description}</p>
            <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-ink-muted">What's planned</h2>
            <ul className="mt-2 space-y-1.5">
              {planned.map((item) => (
                <li key={item} className="flex gap-2">
                  <Icon name="check" className="mt-0.5 size-5 shrink-0 text-brand-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            {access && (
              <p className="mt-6 flex items-center gap-2 text-sm text-ink-muted">
                <Icon name={access === 'account' ? 'lock' : 'user'} className="size-4" />
                {accessNote[access]}
              </p>
            )}
            <Link to="/play" className={`${buttonClass('secondary')} mt-6`}>
              Back to Play
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
