import { Component, type ReactNode } from 'react'
import { buttonClass, cardClass } from './styles'

/** Shows a recoverable message instead of a blank page when a page crashes. Reset it with a `key`. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    console.error('ChessWorks page crashed:', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <section className={`${cardClass} p-6`} role="alert">
        <h1 className="text-xl font-bold">Something went wrong on this page</h1>
        <p className="mt-2 text-ink-muted">
          Reload to try again, or pick another page from the menu. Games in progress on this page can't be recovered.
        </p>
        <p className="mt-2 font-mono text-xs text-ink-muted">{this.state.error.message}</p>
        <button type="button" className={`${buttonClass('primary')} mt-4`} onClick={() => window.location.reload()}>
          Reload
        </button>
      </section>
    )
  }
}
