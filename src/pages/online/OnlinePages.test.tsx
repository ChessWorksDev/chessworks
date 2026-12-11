import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { OnlineView } from '../../../supabase/functions/_shared/online.ts'
import App from '../../App'
import { auth } from '../../stores/auth'

const fake = await vi.hoisted(async () => (await import('../../test/fakeSupabase')).fakeSupabase())
vi.mock('../../services/supabase/client', () => ({ supabase: fake.client, isSupabaseConfigured: true }))

// The online server, scripted: one "waiting" answer, then a match; the game is a finished rated win.
const server = vi.hoisted(() => ({ seeks: 0, unseeks: 0, order: [] as string[], hold: null as Promise<void> | null }))
const finished: OnlineView = {
  roomId: '00000000-0000-4000-8000-000000000001',
  status: 'completed',
  version: 9,
  players: { w: 'Knightly', b: 'Rookie' },
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
  pgn: '1. f3 e5 2. g4 Qh4# 0-1',
  moveCount: 4,
  clock: { w: 590_000, b: 595_000, turnStartedAt: null },
  serverNow: 0,
  drawOffer: null,
  drawDeclinedBy: null,
  outcome: { result: '0-1', reason: 'checkmate' },
  expiresAt: 0,
  rated: true,
  accounts: {
    w: { id: 'w', username: 'Knightly', avatar: null, rating: 100 },
    b: { id: 'b', username: 'Rookie', avatar: null, rating: 100 },
  },
  ratingAfter: { w: 100, b: 287 },
  you: 'b',
}
vi.mock('../../services/multiplayer/online', () => ({
  onlineUrl: 'http://server/online',
  seek: async () => {
    if (server.hold) {
      await server.hold
      server.order.push('seek')
      return { waiting: true, waitingSince: Date.now() }
    }
    return ++server.seeks === 1 ? { waiting: true, waitingSince: Date.now() } : { gameId: finished.roomId }
  },
  unseek: async () => {
    server.unseeks++
    server.order.push('unseek')
  },
  callOnline: async () => ({ state: finished }),
}))

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

beforeAll(async () => {
  await auth.signUp({ username: 'Rookie', password: 'correct horse', avatar: null })
})
afterEach(cleanup)

describe('online play', () => {
  it('searches until the server pairs us, then opens the game', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderAt('/play/online')
    fireEvent.click(await screen.findByRole('button', { name: 'Find an opponent' }))
    expect(await screen.findByRole('heading', { name: 'Finding an opponent…' })).toBeInTheDocument()
    expect(screen.getByText(/Rated 10\+0/)).toBeInTheDocument()
    await vi.advanceTimersByTimeAsync(3000)
    expect(await screen.findByText('Rated · 10+0')).toBeInTheDocument()
    expect(server.seeks).toBe(2)
    expect(server.unseeks).toBe(1) // leaving the search takes us out of the queue
    vi.useRealTimers()
  })

  it('leaves the queue only after a search request still on its way', async () => {
    let release!: () => void
    server.hold = new Promise((r) => (release = r))
    server.order = []
    renderAt('/play/online')
    fireEvent.click(await screen.findByRole('button', { name: 'Find an opponent' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(server.order).toEqual([]) // the seek hasn't answered, so unseek waits
    release()
    await vi.waitFor(() => expect(server.order).toEqual(['seek', 'unseek']))
    server.hold = null
  })

  it('shows the rating change after a rated game', async () => {
    renderAt(`/online/${finished.roomId}`)
    expect(await screen.findByText('Your rating: 100 → 287 (+187)')).toBeInTheDocument()
    expect(screen.getByText('(287, +187)')).toBeInTheDocument()
    expect(screen.getByText('10+0 · Rated')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Abort game' })).not.toBeInTheDocument()
  })

  it('asks guests to sign up instead', async () => {
    await auth.signOut()
    renderAt('/friends')
    expect(await screen.findByRole('heading', { name: 'This needs a free account' })).toBeInTheDocument()
  })
})
