import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parsePgn } from '../../features/review/pgn'

vi.mock('../../services/stockfish', () => ({ getEngine: () => ({ search: () => new Promise(() => {}) }) }))
vi.mock('../../services/sound', () => ({ playSound: () => {} }))

afterEach(cleanup)

describe('game review page', () => {
  it('reads PGNs with names, and explains bad ones', () => {
    const ok = parsePgn('[White "Ana"]\n[Black "?"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0')
    expect(typeof ok !== 'string' && [ok.history.length, ok.players]).toEqual([7, { w: 'Ana', b: 'Black' }])
    expect(parsePgn('1. e4 e5 2. Ke3 Ke6')).toMatch(/valid PGN/)
    expect(parsePgn('[White "Ana"]')).toMatch(/no moves/)
  })

  it('opens a pasted game in the review, named after its opening', async () => {
    const { ReviewPage } = await import('./ReviewPage')
    render(
      <MemoryRouter>
        <ReviewPage />
      </MemoryRouter>,
    )
    fireEvent.change(screen.getByLabelText(/Paste a game/), { target: { value: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Review game' }))
    expect(await screen.findByText('Ruy Lopez: Morphy Defense')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Evaluation' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Review another game' }))
    expect(screen.getByLabelText(/Paste a game/)).toBeInTheDocument()
  })
})
