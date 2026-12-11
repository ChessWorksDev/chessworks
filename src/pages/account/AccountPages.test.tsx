import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { auth } from '../../stores/auth'

const fake = await vi.hoisted(async () => (await import('../../test/fakeSupabase')).fakeSupabase())
vi.mock('../../services/supabase/client', () => ({ supabase: fake.client, isSupabaseConfigured: true }))

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const type = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const sidebar = () => within(screen.getByRole('complementary', { hidden: true }))

async function signUp(username: string, password = 'correct horse') {
  renderAt('/signup')
  type(/^Username/, username)
  type(/^Password/, password)
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

afterEach(async () => {
  cleanup()
  if (auth.get().status === 'signedIn') await auth.signOut()
})

describe('accounts', () => {
  it('signs up, shows the profile, logs out, and logs back in', async () => {
    renderAt('/signup')
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument()
    type(/^Username/, 'Knightly')
    type(/^Password/, 'correct horse')
    fireEvent.click(screen.getByRole('radio', { name: 'Portrait 6' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('heading', { name: 'Knightly' })).toBeInTheDocument()
    expect(screen.getByText('Overall rating').nextSibling).toHaveTextContent('1200provisional')
    expect(fake.users[0].email).toBe('knightly@players.chessworks.invalid') // a placeholder that can never get mail
    expect(sidebar().getByText('Rating 1200')).toBeInTheDocument()
    expect(fake.profiles[0]).toMatchObject({ username: 'Knightly', avatar_url: 'avatar:portrait-f' })

    fireEvent.click(sidebar().getByRole('button', { name: 'Log out' }))
    expect(await sidebar().findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(sidebar().getByText('Guest player')).toBeInTheDocument()

    cleanup()
    renderAt('/login')
    type('Username', 'KNIGHTLY') // usernames log in in any case
    type('Password', 'wrong password')
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.')

    type('Password', 'correct horse')
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { name: 'Knightly' })).toBeInTheDocument()
  })

  it('checks the form before sending anything', async () => {
    renderAt('/signup')
    type(/^Username/, 'Guest42')
    type(/^Password/, 'short')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('That name is reserved. Pick another.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Username/)).toHaveAttribute('aria-invalid', 'true')
    expect(fake.users).toHaveLength(1) // only the first test's account
  })

  it('refuses a username that is already taken, in any case', async () => {
    await signUp('KNIGHTLY')
    expect(await screen.findByRole('alert')).toHaveTextContent('That username is taken. Pick another.')
  })

  it('changes the password of a signed-in player', async () => {
    renderAt('/change-password')
    expect(await screen.findByText(/first to change your password/)).toBeInTheDocument()
    cleanup()

    await auth.signIn('knightly', 'correct horse')
    renderAt('/change-password')
    type(/^New password/, 'battery staple')
    type('Type it again', 'battery stapler')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("The passwords don't match.")

    type('Type it again', 'battery staple')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument()
    expect(fake.users[0].password).toBe('battery staple')
  })

  it('lets a signed-in player change their avatar', async () => {
    await auth.signIn('Knightly', 'battery staple')
    renderAt('/profile')
    fireEvent.click(await screen.findByRole('radio', { name: 'Black knight 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save avatar' }))
    expect(await screen.findByText('Avatar saved.')).toBeInTheDocument()
    expect(fake.profiles[0].avatar_url).toBe('avatar:piece-b')
  })
})
