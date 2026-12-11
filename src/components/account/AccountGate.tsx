import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../stores/auth'
import { PageHeader } from '../ui/PageHeader'
import { buttonClass, cardClass } from '../ui/styles'

/** Shows its children to signed-in players; everyone else gets the page title and a way in. */
export function AccountGate({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'signedIn') return children
  return (
    <>
      <PageHeader title={title} description={description} />
      <section className={`${cardClass} max-w-xl p-6`}>
        {status === 'loading' ? (
          <p role="status">Loading…</p>
        ) : status === 'unavailable' ? (
          <p>Accounts aren't set up on this copy of ChessWorks yet, so this page can't work here. Bots and friend rooms still can.</p>
        ) : (
          <>
            <h2 className="text-lg font-bold">This needs a free account</h2>
            <p className="mt-2 text-ink-muted">Only a username and password, no email. Guests can still play bots and friend rooms.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/signup" className={buttonClass()}>
                Sign up
              </Link>
              <Link to="/login" className={buttonClass('secondary')}>
                Log in
              </Link>
            </div>
          </>
        )}
      </section>
    </>
  )
}
