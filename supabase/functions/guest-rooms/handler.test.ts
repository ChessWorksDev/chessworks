// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { createDevRooms } from '../../../scripts/guestRoomsDev.ts'
import type { RoomState, RoomView } from '../_shared/guestRooms.ts'

// The real handler and real migrations on PGlite (Postgres in WebAssembly). Time is simulated.

let t: number
let broadcasts: { topic: string; payload: RoomState }[]
let handler: (req: Request) => Promise<Response>
let db: Awaited<ReturnType<typeof createDevRooms>>['db']

beforeEach(async () => {
  t = Date.UTC(2026, 11, 10, 12)
  broadcasts = []
  ;({ handler, db } = await createDevRooms({
    now: () => t,
    broadcast: async (topic, payload) => void broadcasts.push({ topic, payload }),
  }))
})

type Reply = { status: number; error?: string; token?: string; code?: string; state: RoomView }

/** A browser: remembers its guest token like sessionStorage does. */
function device(ip = '10.0.0.1') {
  let token: string | undefined
  const call = async (action: string, body: Record<string, unknown> = {}): Promise<Reply> => {
    const res = await handler(
      new Request('http://x/guest-rooms', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(token ? { 'x-guest-token': token } : {}) },
        body: JSON.stringify({ action, ...body }),
      }),
    )
    const data = (await res.json()) as Omit<Reply, 'status'>
    if (data.token) token = data.token
    return { status: res.status, ...data }
  }
  return { call, get token() { return token } }
}

const fiveMin = { initialMs: 300_000, incrementMs: 2000 }

async function startGame(hostColor: 'w' | 'b' = 'w') {
  const host = device()
  const guest = device('10.0.0.2')
  const created = await host.call('create', { ...fiveMin, color: hostColor, name: 'Ana' })
  const joined = await guest.call('join', { code: created.code, name: 'Ben' })
  const roomId = created.state.roomId
  const [white, black] = hostColor === 'w' ? [host, guest] : [guest, host]
  let ply = 0
  const move = async (who: typeof host, from: string, to: string, promotion?: string) => {
    const r = await who.call('move', { roomId, ply, move: { from, to, promotion } })
    if (r.status === 200) ply = r.state.moveCount
    return r
  }
  return { host, guest, white, black, roomId, created, joined, move }
}

describe('room creation and joining', () => {
  it('creates a room with a server-generated code and waits', async () => {
    const host = device()
    const r = await host.call('create', { ...fiveMin, color: 'b', name: 'Ana' })
    expect(r.status).toBe(200)
    expect(r.code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
    expect(host.token).toMatch(/^[\w-]{43}$/)
    expect(r.state).toMatchObject({ status: 'waiting', you: 'b', players: { w: null, b: 'Ana' }, timeControl: fiveMin })
  })

  it('stores only hashes, never the code or the token', async () => {
    const host = device()
    const r = await host.call('create', { ...fiveMin, color: 'w', name: 'Ana' })
    const dump = JSON.stringify((await db.query('select * from guest_rooms, guest_sessions')).rows)
    expect(dump).not.toContain(r.code)
    expect(dump).not.toContain(host.token)
  })

  it('joins with a valid code (dashes, spaces and lower case are fine), then both see the same game', async () => {
    const host = device()
    const guest = device('10.0.0.2')
    const created = await host.call('create', { ...fiveMin, color: 'random', name: 'Ana' })
    const code = created.code!.toLowerCase()
    const joined = await guest.call('join', { code: `${code.slice(0, 4)}- ${code.slice(4)}`, name: 'Ben' })
    expect(joined.status).toBe(200)
    expect(joined.state.status).toBe('ready')
    expect(joined.state.you).not.toBe(created.state.you)
    expect(joined.state.players[created.state.you]).toBe('Ana')
    const hostView = await host.call('state', { roomId: created.state.roomId })
    expect(hostView.state).toMatchObject({ status: 'ready', version: joined.state.version, fen: joined.state.fen })
    expect(broadcasts.at(-1)?.topic).toBe(`guest-room:${created.state.roomId}`)
  })

  it('rejects invalid and unknown codes', async () => {
    const guest = device()
    expect((await guest.call('join', { code: 'nope', name: 'Ben' })).status).toBe(400)
    const unknown = await guest.call('join', { code: 'ABCD-EFGH', name: 'Ben' })
    expect(unknown).toMatchObject({ status: 404, error: expect.stringContaining('No room') })
  })

  it('rejects an expired room', async () => {
    const host = device()
    const created = await host.call('create', { ...fiveMin, color: 'w', name: 'Ana' })
    t += 31 * 60_000
    const late = await device('10.0.0.2').call('join', { code: created.code, name: 'Ben' })
    expect(late).toMatchObject({ status: 410, error: expect.stringContaining('expired') })
    expect((await host.call('state', { roomId: created.state.roomId })).state.status).toBe('expired')
  })

  it('rejects a third participant and the host joining their own room', async () => {
    const { host, created, roomId } = await startGame()
    const third = device('10.0.0.3')
    expect(await third.call('join', { code: created.code, name: 'Cat' })).toMatchObject({ status: 409, error: expect.stringContaining('two players') })
    expect((await third.call('state', { roomId })).status).toBe(403)
    expect((await host.call('join', { code: created.code, name: 'Ana' })).status).toBe(409)
  })

  it('lets a joined player rejoin after reloading', async () => {
    const { guest, created } = await startGame()
    const again = await guest.call('join', { code: created.code, name: 'Ben' })
    expect(again.status).toBe(200)
  })

  it('validates names, colors and time controls', async () => {
    const host = device()
    expect((await host.call('create', { ...fiveMin, color: 'w', name: '<script>' })).status).toBe(400)
    expect((await host.call('create', { ...fiveMin, color: 'purple', name: 'Ana' })).status).toBe(400)
    expect((await host.call('create', { initialMs: 1, incrementMs: 0, color: 'w', name: 'Ana' })).status).toBe(400)
  })

  it('rate-limits join attempts per session', async () => {
    const guesser = device()
    let last: Reply | undefined
    for (let i = 0; i < 31; i++) last = await guesser.call('join', { code: 'ABCD-EFGH', name: 'Eve' })
    expect(last!.status).toBe(429)
  })

  it('lets the host cancel a waiting room', async () => {
    const host = device()
    const created = await host.call('create', { ...fiveMin, color: 'w', name: 'Ana' })
    expect((await host.call('cancel', { roomId: created.state.roomId })).state.status).toBe('expired')
    expect((await device('10.0.0.2').call('join', { code: created.code, name: 'Ben' })).status).toBe(410)
  })
})

describe('moves', () => {
  it('accepts legal moves and syncs both devices', async () => {
    const { white, black, roomId, move } = await startGame('b')
    expect((await move(white, 'e2', 'e4')).state).toMatchObject({ status: 'active', moveCount: 1 })
    const seen = await black.call('state', { roomId })
    expect(seen.state.fen).toContain('4P3')
    expect(broadcasts.at(-1)?.payload.moveCount).toBe(1)
    expect(broadcasts.at(-1)?.payload).not.toHaveProperty('you')
  })

  it('rejects illegal moves, wrong turns, non-members and bad input', async () => {
    const { white, black, roomId, move } = await startGame()
    expect(await move(white, 'e2', 'e5')).toMatchObject({ status: 400, error: 'Illegal move.' })
    expect(await move(black, 'e7', 'e5')).toMatchObject({ status: 409, error: "It's not your turn." })
    expect((await white.call('move', { roomId, ply: 0, move: { from: 'z9', to: 'e4' } })).status).toBe(400)
    const stranger = device('10.0.0.9')
    await stranger.call('create', { ...fiveMin, color: 'w', name: 'Zed' }) // gets a valid token
    expect((await stranger.call('move', { roomId, ply: 0, move: { from: 'e2', to: 'e4' } })).status).toBe(403)
    expect((await white.call('state', { roomId: 'not-a-uuid' })).status).toBe(400)
  })

  it('rejects duplicate submissions', async () => {
    const { white, roomId } = await startGame()
    const send = () => white.call('move', { roomId, ply: 0, move: { from: 'e2', to: 'e4' } })
    const [a, b] = await Promise.all([send(), send()])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect((await white.call('state', { roomId })).state.moveCount).toBe(1)
  })
})

describe('game completion', () => {
  it("fool's mate completes the game with a result and PGN", async () => {
    const { white, black, roomId, move } = await startGame()
    await move(white, 'f2', 'f3')
    await move(black, 'e7', 'e5')
    await move(white, 'g2', 'g4')
    const mate = await move(black, 'd8', 'h4')
    expect(mate.state).toMatchObject({ status: 'completed', outcome: { result: '0-1', reason: 'checkmate' } })
    expect(mate.state.pgn).toContain('[White "Ana"]')
    expect(mate.state.pgn).toContain('0-1')
    expect((await white.call('move', { roomId, ply: 4, move: { from: 'a2', to: 'a3' } })).status).toBe(409)
  })

  it('resignation, and draw offer → decline → offer → accept', async () => {
    const a = await startGame()
    expect((await a.black.call('resign', { roomId: a.roomId })).state.outcome).toEqual({ result: '1-0', reason: 'resignation' })

    const g = await startGame()
    await g.move(g.white, 'e2', 'e4')
    expect((await g.white.call('accept-draw', { roomId: g.roomId })).status).toBe(409)
    expect((await g.white.call('offer-draw', { roomId: g.roomId })).state.drawOffer).toBe('w')
    expect((await g.white.call('offer-draw', { roomId: g.roomId })).status).toBe(409)
    expect((await g.black.call('decline-draw', { roomId: g.roomId })).state).toMatchObject({ drawOffer: null, drawDeclinedBy: 'b' })
    await g.white.call('offer-draw', { roomId: g.roomId })
    expect((await g.black.call('accept-draw', { roomId: g.roomId })).state.outcome).toEqual({ result: '1/2-1/2', reason: 'agreement' })
  })

  it('promotes a pawn', async () => {
    const g = await startGame()
    const line: [boolean, string, string][] = [
      [true, 'h2', 'h4'], [false, 'g7', 'g5'], [true, 'h4', 'g5'], [false, 'h7', 'h6'],
      [true, 'g5', 'h6'], [false, 'f8', 'g7'], [true, 'h6', 'g7'], [false, 'g8', 'f6'],
    ]
    for (const [isWhite, from, to] of line) expect((await g.move(isWhite ? g.white : g.black, from, to)).status).toBe(200)
    const r = await g.move(g.white, 'g7', 'h8', 'q')
    expect(r.status).toBe(200)
    expect(r.state.fen.split(' ')[0]).toContain('Q')
  })
})

describe('clocks', () => {
  it('starts after White’s first move, charges elapsed time and adds the increment', async () => {
    const { white, black, move } = await startGame()
    t += 10_000
    expect((await move(white, 'e2', 'e4')).state.clock).toMatchObject({ w: 300_000, b: 300_000, turnStartedAt: t })
    t += 7_000
    expect((await move(black, 'e7', 'e5')).state.clock).toMatchObject({ w: 300_000, b: 295_000 })
    t += 1_000
    expect((await move(white, 'g1', 'f3')).state.clock).toMatchObject({ w: 301_000, b: 295_000 })
  })

  it('reports server time so clients can show the running clock', async () => {
    const { white, black, roomId, move } = await startGame()
    await move(white, 'e2', 'e4')
    t += 4_000
    const s = (await black.call('state', { roomId })).state
    expect(s.serverNow - s.clock.turnStartedAt!).toBe(4_000)
  })

  it('a disconnected player loses on time; the game finishes when anyone checks', async () => {
    const { white, black, roomId, move } = await startGame()
    await move(white, 'e2', 'e4')
    await move(black, 'e7', 'e5')
    // White's device goes offline. White's clock keeps running on the server.
    t += 301_000
    const seen = await black.call('state', { roomId })
    expect(seen.state).toMatchObject({ status: 'completed', outcome: { result: '0-1', reason: 'timeout' }, clock: { w: 0 } })
    // White reconnects with the same token and sees the result.
    expect((await white.call('state', { roomId })).state.outcome?.reason).toBe('timeout')
    expect((await move(white, 'g1', 'f3')).status).toBe(409)
  })

  it('aborts a game when White never makes a first move', async () => {
    const { black, roomId } = await startGame()
    t += 11 * 60_000
    expect((await black.call('state', { roomId })).state.status).toBe('expired')
  })
})

describe('housekeeping', () => {
  it('deletes rooms a day after they expire', async () => {
    const host = device()
    const old = await host.call('create', { ...fiveMin, color: 'w', name: 'Ana' })
    t += 25 * 60 * 60_000 + 31 * 60_000
    await host.call('create', { ...fiveMin, color: 'w', name: 'Ana' })
    expect((await db.query('select id from guest_rooms where id = $1', [old.state.roomId])).rows).toHaveLength(0)
  })

  it('answers CORS preflight and rejects other methods', async () => {
    expect((await handler(new Request('http://x', { method: 'OPTIONS' }))).status).toBe(204)
    expect((await handler(new Request('http://x', { method: 'GET' }))).status).toBe(405)
    expect((await handler(new Request('http://x', { method: 'POST', body: '{"action":"constructor"}' }))).status).toBe(400)
  })
})
