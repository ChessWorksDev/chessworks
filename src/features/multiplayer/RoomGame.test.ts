import { describe, expect, it, vi } from 'vitest'
import type { RoomView } from '../../../supabase/functions/_shared/guestRooms.ts'
import { RoomsError } from '../../services/multiplayer/guestRooms'
import { updateSettings } from '../../stores/settings'
import { roomsBackend } from '../../test/roomsBackend'
import { RoomGame } from './RoomGame'

updateSettings({ sound: false })
const tc = { initialMs: 60_000, incrementMs: 0 }

describe('RoomGame against the real server', () => {
  it('two devices play: moves show at once, sync through the server, and turns are enforced', async () => {
    const { device } = await roomsBackend()
    const ana = device()
    const ben = device()
    const room = await ana('create', { ...tc, color: 'w', name: 'Ana' })
    const joined = await ben('join', { code: room.code, name: 'Ben' })
    const white = new RoomGame({ ...joined.state, you: 'w' }, ana)
    const black = new RoomGame(joined.state, ben)

    expect(black.move({ from: 'e7', to: 'e5' })).toBe(false) // not Black's turn
    expect(white.move({ from: 'e2', to: 'e4' })).toBe(true)
    expect(white.getSnapshot().history.map((m) => m.san)).toEqual(['e4']) // optimistic
    await vi.waitFor(() => expect(white.getSnapshot().status).toBe('active')) // confirmed

    black.apply((await ben('state', { roomId: black.roomId })).state) // what a poll or broadcast delivers
    expect(black.getSnapshot().history.map((m) => m.san)).toEqual(['e4'])
    expect(black.getSnapshot().clock.running).toBe('b')
    expect(black.move({ from: 'e7', to: 'e5' })).toBe(true)
    await vi.waitFor(() => expect(black.getSnapshot().turn).toBe('w'))
  })
})

describe('RoomGame', () => {
  const state = (over: Partial<RoomView> = {}): RoomView => ({
    roomId: 'r',
    status: 'active',
    version: 3,
    players: { w: 'Ana', b: 'Ben' },
    timeControl: tc,
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    pgn: '1. e4 *',
    moveCount: 1,
    clock: { w: 60_000, b: 50_000, turnStartedAt: 1_000_000 },
    serverNow: 1_004_000,
    drawOffer: null,
    drawDeclinedBy: null,
    outcome: null,
    expiresAt: 2_000_000,
    you: 'b',
    ...over,
  })

  it("maps the server's running clock onto this device's time", () => {
    const g = new RoomGame(state(), vi.fn(), () => 500)
    const { clock } = g.getSnapshot()
    expect(clock).toMatchObject({ running: 'b', b: 50_000, since: 500 - 4_000 })
  })

  it('reverts an optimistic move the server refuses, and shows why', async () => {
    const refused = new RoomsError("It's not your turn.", 409, state())
    const g = new RoomGame(state(), vi.fn().mockRejectedValue(refused), () => 0)
    expect(g.move({ from: 'e7', to: 'e5' })).toBe(true)
    expect(g.getSnapshot().history).toHaveLength(2)
    await vi.waitFor(() => expect(g.getSnapshot().history).toHaveLength(1))
    expect(g.getSnapshot().error).toBe("It's not your turn.")
  })

  it('ignores stale states', () => {
    const g = new RoomGame(state(), vi.fn())
    g.apply(state({ version: 2, moveCount: 0, pgn: '', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }))
    expect(g.getSnapshot().history).toHaveLength(1)
  })

  it('keeps the last confirmed position when the server is unreachable', async () => {
    const g = new RoomGame(state(), vi.fn().mockRejectedValue(new RoomsError("Can't reach the ChessWorks server.", 0)), () => 0)
    g.move({ from: 'e7', to: 'e5' })
    await vi.waitFor(() => expect(g.getSnapshot().error).toContain("Can't reach"))
    expect(g.getSnapshot().history).toHaveLength(1)
  })
})
