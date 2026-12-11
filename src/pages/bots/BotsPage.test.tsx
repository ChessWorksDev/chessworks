import { Chess } from 'chess.js'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSettings } from '../../stores/settings'
import { personas } from '../../features/bots/chatter'
import { BotsPage } from './BotsPage'

// Fake engine: always plays the first legal move. The real engine is covered in engine.test.ts.
const search = vi.fn(async (fen: string, _limits?: unknown, _options?: unknown) => {
  const move = new Chess(fen).moves({ verbose: true })[0].lan
  return { bestMove: move, lines: [{ multipv: 1, depth: 3, score: 0, mate: null, pv: [move] }] }
})
vi.mock('../../services/stockfish', () => ({
  getEngine: () => ({ ready: Promise.resolve(), newGame: async () => {}, search }),
}))

const moves = () => within(screen.getByRole('list', { name: 'Moves' })).queryAllByRole('button')

beforeEach(() => {
  updateSettings({ sound: false })
  search.mockClear()
})
afterEach(cleanup)

describe('bots page', () => {
  it('lists bots with level, rating and personality, and engine difficulties', () => {
    render(
      <MemoryRouter>
        <BotsPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: /Blaze.*≈1200.*Intermediate.*Aggressive/ })).toBeInTheDocument()
    const difficulty = screen.getByRole('group', { name: 'Difficulty' })
    expect(within(difficulty).getAllByRole('button')).toHaveLength(7)
  })

  it('plays a full flow: pick bot, color, start, bot replies', async () => {
    render(
      <MemoryRouter>
        <BotsPage />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Pip/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Black' }))
    const startButton = await screen.findByRole('button', { name: 'Play Pip' })
    fireEvent.click(startButton)

    // Pip plays White and moves first.
    await vi.waitFor(() => expect(moves()).toHaveLength(1))
    expect(search.mock.calls[0][2]).toEqual({ 'Skill Level': 18, MultiPV: 5 })
    // He sits across the board and greets you.
    const pip = screen.getByRole('region', { name: 'Pip, your opponent' })
    expect(personas.pip.lines.greet).toContain(within(pip).getByText((_, el) => el?.className === 'sr-only').textContent)
    expect(screen.getByText('(≈2400)')).toBeInTheDocument()

    // Human replies on the board; the bot answers.
    const board = screen.getByRole('group', { name: /^Chessboard/ })
    fireEvent.click(within(board).getByRole('button', { name: /^e7,/ }))
    fireEvent.click(within(board).getByRole('button', { name: /^e5/ }))
    await vi.waitFor(() => expect(moves()).toHaveLength(3))
  })

  it('bot answers a draw offer', async () => {
    render(
      <MemoryRouter>
        <BotsPage />
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Play Pebble' }))
    const board = screen.getByRole('group', { name: /^Chessboard/ })
    fireEvent.click(within(board).getByRole('button', { name: /^e2,/ }))
    fireEvent.click(within(board).getByRole('button', { name: /^e4/ }))
    await vi.waitFor(() => expect(moves()).toHaveLength(2))
    fireEvent.click(screen.getByRole('button', { name: 'Offer draw' }))
    expect(screen.getByText(/Waiting for Pebble/)).toBeInTheDocument()
    // Level position at move 2: the bot declines.
    await vi.waitFor(() => expect(screen.getByText('Pebble declined the draw.')).toBeInTheDocument(), { timeout: 3000 })
  })
})
