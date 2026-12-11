import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { primaryNav, secondaryNav } from './components/navigation/navItems'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

afterEach(cleanup)

describe('navigation', () => {
  it('shows every primary and secondary nav link', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const { label } of [...primaryNav, ...secondaryNav]) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument()
    }
  })

  it.each([...primaryNav, ...secondaryNav].filter((i) => i.to !== '/'))('$label route renders a page heading', ({ to }) => {
    renderAt(to)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('navigates when a nav link is clicked', () => {
    renderAt('/')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Tournaments' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tournaments' })).toBeInTheDocument()
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', () => {
    renderAt('/nope')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('guest entry points', () => {
  it('home puts bot and friend play first, no sign-up needed', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No sign-up needed')
    expect(screen.getAllByRole('link', { name: /Play a Bot/ })[0]).toHaveAttribute('href', '/bots')
    expect(screen.getAllByRole('link', { name: /Play a Friend/ })[0]).toHaveAttribute('href', '/play/friend')
    expect(screen.getByText("Guest games aren't saved after you leave.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'play two players on this device' })).toHaveAttribute('href', '/play/local')
  })

  it('play menu marks which modes need an account', () => {
    renderAt('/play')
    expect(screen.getByRole('link', { name: /Play Online.*Account required/ })).toHaveAttribute('href', '/play/online')
    expect(screen.getByRole('link', { name: /Play a Friend.*No account needed/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Play a Bot.*No account needed/ })).toBeInTheDocument()
  })

  it('account pages say so honestly when this copy has no Supabase project', () => {
    for (const path of ['/login', '/signup', '/change-password']) {
      renderAt(path)
      expect(screen.getByText(/Accounts aren't set up on this copy of ChessWorks yet/)).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      cleanup()
    }
  })

  it('guest can rename themselves on the profile page', () => {
    renderAt('/profile')
    const input = screen.getByLabelText('Display name')
    fireEvent.change(input, { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('at least 2')

    fireEvent.change(input, { target: { value: 'Rook Lover' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('saved')
    expect(screen.getByRole('heading', { name: 'Rook Lover' })).toBeInTheDocument()
  })
})

describe('error boundary', () => {
  it('shows a message instead of a blank page when a page crashes', async () => {
    const { ErrorBoundary } = await import('./components/ui/ErrorBoundary')
    const Boom = () => {
      throw new Error('kaboom')
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
    expect(screen.getByText('kaboom')).toBeInTheDocument()
    spy.mockRestore()
  })
})
