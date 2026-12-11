import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSettings } from '../../stores/settings'
import { roomsBackend } from '../../test/roomsBackend'

// The page talks to the real guest-rooms server (on PGlite) through a mocked endpoint URL.
const backend = vi.hoisted(() => ({ fetch: null as typeof fetch | null }))
vi.mock('../../services/multiplayer/guestRooms', async (importActual) => {
  const actual = await importActual<typeof import('../../services/multiplayer/guestRooms')>()
  const callRooms = actual.createRoomsClient('http://rooms.test', ((...a: Parameters<typeof fetch>) => backend.fetch!(...a)) as typeof fetch)
  return {
    ...actual,
    roomsUrl: 'http://rooms.test',
    callRooms,
    watchRoom: (id: string, you: 'w' | 'b', onState: never, onError: never) => actual.watchRoom(id, you, onState, onError, callRooms),
  }
})
const { PlayFriendPage } = await import('./PlayFriendPage')

const page = (url = '/play/friend') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <PlayFriendPage />
    </MemoryRouter>,
  )

let friend: Awaited<ReturnType<typeof roomsBackend>>['device']

beforeEach(async () => {
  updateSettings({ sound: false })
  sessionStorage.clear()
  const b = await roomsBackend()
  backend.fetch = b.fetchImpl
  friend = b.device
})
afterEach(cleanup)

describe('play a friend', () => {
  it('creates a room, shows the code, and starts when a friend on another device joins', async () => {
    page()
    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create room' }))
    const code = (await screen.findByLabelText(/^Room code \w \w/)).textContent!
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(screen.getByText(/You play White/)).toBeInTheDocument()

    // Second device joins through the server; this page notices by polling (no Realtime in tests).
    const other = friend()
    const joined = await other('join', { code, name: 'Ben' })
    expect(joined.state.you).toBe('b')
    expect(await screen.findByText('Ben', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByText(/Make the first move/)).toBeInTheDocument()

    // Our move reaches the other device.
    const board = screen.getByRole('group', { name: /^Chessboard/ })
    fireEvent.click(within(board).getByRole('button', { name: /^e2,/ }))
    fireEvent.click(within(board).getByRole('button', { name: /^e4/ }))
    await vi.waitFor(async () => expect((await other('state', { roomId: joined.state.roomId })).state.moveCount).toBe(1))

    // The other device's reply shows up here.
    await other('move', { roomId: joined.state.roomId, ply: 1, move: { from: 'e7', to: 'e5' } })
    await vi.waitFor(() => expect(within(screen.getByRole('list', { name: 'Moves' })).getAllByRole('button')).toHaveLength(2), { timeout: 4000 })
  })

  it('shows the server’s reason when a code is wrong, and prefills codes from invite links', async () => {
    page('/play/friend?code=abcdefgh')
    const input = screen.getByLabelText('Room code from your friend')
    expect(input).toHaveValue('ABCD-EFGH')
    fireEvent.click(screen.getByRole('button', { name: 'Join game' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No room matches that code')
  })

  it('reconnects to the room after a reload', async () => {
    const first = page()
    fireEvent.click(screen.getByRole('button', { name: 'Create room' }))
    const code = (await screen.findByLabelText(/^Room code \w \w/)).textContent
    first.unmount()
    page() // same tab: sessionStorage keeps the guest token and room
    expect(await screen.findByLabelText(/^Room code \w \w/)).toHaveTextContent(code!)
  })
})
