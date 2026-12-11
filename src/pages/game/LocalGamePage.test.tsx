import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { updateSettings } from '../../stores/settings'
import { LocalGamePage } from './LocalGamePage'

// Square buttons respond to keyboard activation (click with detail 0), which is what fireEvent.click sends.
const sq = (name: string) =>
  within(screen.getByRole('group', { name: /^Chessboard/ })).getByRole('button', { name: new RegExp(`^${name}(,|$)`) })
const play = (from: string, to: string) => {
  fireEvent.click(sq(from))
  fireEvent.click(sq(to))
}

function start(tc = '5+0') {
  render(
    <MemoryRouter>
      <LocalGamePage />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: tc }))
  fireEvent.click(screen.getByRole('button', { name: 'Start game' }))
}

beforeEach(() => updateSettings({ sound: false, showLegalMoves: true }))
afterEach(cleanup)

describe('local game page', () => {
  it('plays moves on the board and lists them', () => {
    start()
    play('e2', 'e4')
    play('e7', 'e5')
    const moves = screen.getByRole('list', { name: 'Moves' })
    expect(within(moves).getByRole('button', { name: 'e4' })).toBeInTheDocument()
    expect(within(moves).getByRole('button', { name: 'e5' })).toBeInTheDocument()
    expect(sq('e4')).toHaveAccessibleName('e4, white pawn')
    expect(screen.getByText('White to move')).toBeInTheDocument()
  })

  it('ignores illegal moves and the wrong side', () => {
    start()
    play('e7', 'e5') // black piece on white's turn: not selectable
    play('e2', 'e5') // illegal pawn jump
    expect(within(screen.getByRole('list', { name: 'Moves' })).queryAllByRole('button')).toHaveLength(0)
  })

  it('shows the result after checkmate, then offers a rematch', () => {
    start()
    play('f2', 'f3')
    play('e7', 'e5')
    play('g2', 'g4')
    play('d8', 'h4')
    const dialog = screen.getByRole('dialog', { name: 'Black wins' })
    expect(dialog).toHaveTextContent('by checkmate')
    expect((screen.getByLabelText('PGN') as HTMLTextAreaElement).value).toContain('[Result "0-1"]')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Review game' }))
    expect(screen.getByRole('heading', { name: 'Game review' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rematch' }))
    expect(within(screen.getByRole('list', { name: 'Moves' })).queryAllByRole('button')).toHaveLength(0)
  })

  it('promotes through the piece picker', () => {
    start()
    for (const [f, t] of [['h2', 'h4'], ['g7', 'g5'], ['h4', 'g5'], ['g8', 'f6'], ['g5', 'g6'], ['f6', 'e4'], ['g6', 'g7'], ['e4', 'd6']]) play(f, t)
    play('g7', 'h8')
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Choose promotion piece' })).getByRole('button', { name: 'white knight' }))
    expect(within(screen.getByRole('list', { name: 'Moves' })).getByRole('button', { name: 'gxh8=N' })).toBeInTheDocument()
  })

  it('resigns after confirmation and handles draw offers', () => {
    start()
    play('e2', 'e4')
    play('e7', 'e5')
    fireEvent.click(screen.getByRole('button', { name: 'Offer draw' }))
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(screen.queryByText(/offers a draw/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Resign' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Resign as White?' })).getByRole('button', { name: 'Resign' }))
    expect(screen.getByRole('dialog', { name: 'Black wins' })).toHaveTextContent('by resignation')
  })

  it('steps back through moves without allowing moves on old positions', () => {
    start()
    play('e2', 'e4')
    play('e7', 'e5')
    fireEvent.click(screen.getByRole('button', { name: 'Previous move' }))
    expect(screen.getByText(/Viewing move 1 of 2/)).toBeInTheDocument()
    expect(sq('e5')).toHaveAccessibleName('e5')
    play('d2', 'd4') // board is read-only while viewing history
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }))
    expect(within(screen.getByRole('list', { name: 'Moves' })).getAllByRole('button')).toHaveLength(2)
  })

  it('rejects invalid custom time controls', () => {
    render(
      <MemoryRouter>
        <LocalGamePage />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Custom time' }))
    fireEvent.change(screen.getByLabelText('Minutes per player'), { target: { value: '0' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Minutes must be between')
    expect(screen.getByRole('button', { name: 'Start game' })).toBeDisabled()
  })
})
