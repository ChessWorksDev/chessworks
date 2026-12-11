import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Chess } from 'chess.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MATE_SCORE, type SearchResult } from '../../services/stockfish/engine'
import { GameReview } from './GameReview'

const sounds = vi.hoisted(() => [] as string[])
vi.mock('../../services/sound', () => ({ playSound: (name: string) => sounds.push(name) }))

const game = new Chess()
game.loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#')
const history = game.history({ verbose: true })

// A stand-in engine: it only knows that 3...Nf6 allows mate. Every other move counts as the best one.
const beforeNf6 = history[5].before
const afterNf6 = history[5].after
const search = async (fen: string): Promise<SearchResult> => {
  if (fen === beforeNf6) return { bestMove: 'g7g6', lines: [{ multipv: 1, depth: 12, score: 0, mate: null, pv: ['g7g6'] }] }
  if (fen === afterNf6) return { bestMove: 'h5f7', lines: [{ multipv: 1, depth: 12, score: MATE_SCORE - 1, mate: 1, pv: ['h5f7'] }] }
  return { bestMove: null, lines: [] }
}

const bubble = () => screen.getByText((_, el) => el?.getAttribute('aria-live') === 'polite' && el.tagName === 'DIV')
// React applies updates when each act() ends, so every step of the replay needs its own act():
// one for Pip to finish talking, one for the pause before the next move.
const advance = () => act(() => vi.advanceTimersByTimeAsync(5000))
const next = async (moves = 1) => {
  for (let i = 0; i < moves; i++) {
    await advance()
    await advance()
  }
}
const stillToType = () => bubble().querySelector('.invisible')?.textContent

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('game review', () => {
  it('replays the game by itself, grading each move', async () => {
    const onClose = vi.fn()
    render(<GameReview history={history} players={{ w: 'Ana', b: 'Ben' }} orientation="b" onClose={onClose} search={search} />)
    expect(bubble()).toHaveTextContent("Let's replay the game!")
    await next(6)
    expect(bubble()).toHaveTextContent('3… Nf6 · Ben')
    expect(stillToType()).toMatch(/^Blunder!/) // Pip is about to start typing
    await advance()
    expect(stillToType()).toBe('')
    expect(bubble()).toHaveTextContent('Blunder! This lets your opponent checkmate you in 1, starting with Qxf7#. g6 was the move.')
    expect(within(bubble()).getByRole('img', { name: 'Blunder' })).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: /^f6,/ })).getByRole('img', { name: 'Blunder' })).toBeInTheDocument()

    await next()
    expect(bubble()).toHaveTextContent('Checkmate! Qxf7# wins the game.')
    expect(sounds.filter((x) => x !== 'talk')).toEqual(['move', 'move', 'move', 'move', 'move', 'move', 'capture'])
    expect(sounds).toContain('talk')
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument() // stopped at the end
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('pauses, and steps with the arrows', async () => {
    render(<GameReview history={history} players={{ w: 'Ana', b: 'Ben' }} orientation="w" onClose={() => {}} search={search} />)
    await next(2)
    expect(bubble()).toHaveTextContent('1… e5')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await next(3)
    expect(bubble()).toHaveTextContent('1… e5') // paused

    fireEvent.click(screen.getByRole('button', { name: 'Next move' }))
    expect(bubble()).toHaveTextContent('2. Bc4 · Ana')
    expect(bubble()).toHaveTextContent('Best move!')
    fireEvent.click(screen.getByRole('button', { name: 'Previous move' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous move' }))
    expect(bubble()).toHaveTextContent('1. e4 · Ana')
    fireEvent.keyDown(window, { key: 'End' })
    expect(bubble()).toHaveTextContent('Checkmate!')

    fireEvent.click(screen.getByRole('button', { name: 'Play' })) // from the end: starts over
    expect(bubble()).toHaveTextContent("Let's replay the game!")
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  })
})

describe('review analysis', () => {
  it('shows accuracy, the best-move arrow and engine lines, and reports the finished review once', async () => {
    const onComplete = vi.fn()
    render(
      <GameReview
        history={history}
        players={{ w: 'Ana', b: 'Ben' }}
        orientation="w"
        onClose={() => {}}
        search={search}
        onComplete={onComplete}
      />,
    )
    await advance()
    expect(onComplete).toHaveBeenCalledTimes(1)
    const reviews = onComplete.mock.calls[0][0]
    expect(reviews).toHaveLength(7)
    // White never slipped; Ben's 3...Nf6 threw the game away.
    const summary = screen.getByRole('region', { name: 'Game summary' })
    const [ana, ben] = within(summary)
      .getAllByRole('definition')
      .map((d) => d.textContent)
    expect(ana).toBe('100%')
    expect(parseFloat(ben!)).toBeLessThan(80)
    fireEvent.click(screen.getByRole('button', { name: 'Last move' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous move' }))
    // At 3...Nf6, the arrow shows g7-g6 and the engine line starts "3… g6".
    expect(screen.getByTestId('board-arrow')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /Engine lines before Nf6/ })).toHaveTextContent('3… g6')
    expect(screen.getByRole('meter', { name: 'Evaluation' })).toHaveAttribute('aria-valuetext', 'M1 for White')
  })

  it('opens a saved review without running the engine', async () => {
    const first = vi.fn()
    render(
      <GameReview
        history={history}
        players={{ w: 'Ana', b: 'Ben' }}
        orientation="w"
        onClose={() => {}}
        search={search}
        onComplete={first}
      />,
    )
    await advance()
    const reviews = first.mock.calls[0][0]
    cleanup()
    const engine = vi.fn(search)
    const onComplete = vi.fn()
    render(
      <GameReview
        history={history}
        players={{ w: 'Ana', b: 'Ben' }}
        orientation="w"
        onClose={() => {}}
        search={engine}
        saved={reviews as never}
        onComplete={onComplete}
      />,
    )
    await advance()
    expect(engine).not.toHaveBeenCalled()
    expect(onComplete).not.toHaveBeenCalled()
    expect(screen.getAllByText('100%').length).toBeGreaterThan(0)
  })
})
