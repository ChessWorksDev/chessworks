import type { Chess, Color, PieceSymbol } from 'chess.js'

// chess.js is the only rules authority. This module turns its answers into ChessWorks game results.

export type Result = '1-0' | '0-1' | '1/2-1/2'
export type EndReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'fifty-move'
  | 'insufficient'
  | 'resignation'
  | 'agreement'
  | 'timeout'
  | 'timeout-insufficient'

export type GameOutcome = { result: Result; reason: EndReason }

export const colorName = (c: Color) => (c === 'w' ? 'White' : 'Black')

const names: Record<PieceSymbol, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
/** "white knight", for screen-reader labels. */
export const pieceName = (color: Color, type: PieceSymbol) => `${color === 'w' ? 'white' : 'black'} ${names[type]}`
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const winFor = (c: Color): Result => (c === 'w' ? '1-0' : '0-1')

/** Outcome decided by the position alone, or null while the game goes on. */
export function boardOutcome(chess: Chess): GameOutcome | null {
  if (chess.isCheckmate()) return { result: winFor(other(chess.turn())), reason: 'checkmate' }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'threefold' }
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'fifty-move' }
  return null
}

/**
 * The side that ran out of time loses, unless the opponent cannot possibly win:
 * a lone king, or king and a single bishop or knight (the common online-chess rule).
 */
export function timeoutOutcome(chess: Chess, flagged: Color): GameOutcome {
  const winner = other(flagged)
  const pieces = chess
    .board()
    .flat()
    .filter((p) => p && p.color === winner && p.type !== 'k')
  const cannotWin = pieces.length === 0 || (pieces.length === 1 && (pieces[0]!.type === 'b' || pieces[0]!.type === 'n'))
  return cannotWin ? { result: '1/2-1/2', reason: 'timeout-insufficient' } : { result: winFor(winner), reason: 'timeout' }
}

export const resignationOutcome = (resigning: Color): GameOutcome => ({ result: winFor(other(resigning)), reason: 'resignation' })

export function describeOutcome({ result, reason }: GameOutcome): { title: string; detail: string } {
  const winner = result === '1-0' ? 'White' : result === '0-1' ? 'Black' : null
  const title = winner ? `${winner} wins` : 'Draw'
  const detail: Record<EndReason, string> = {
    checkmate: 'by checkmate',
    stalemate: 'by stalemate',
    threefold: 'by threefold repetition',
    'fifty-move': 'by the fifty-move rule',
    insufficient: 'by insufficient material',
    resignation: 'by resignation',
    agreement: 'by agreement',
    timeout: 'on time',
    'timeout-insufficient': 'time ran out, but the opponent could not checkmate',
  }
  return { title, detail: detail[reason] }
}

export const pieceValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** Material on the board for each side, in pawns. */
export function material(chess: Chess): Record<Color, number> {
  const sum = { w: 0, b: 0 }
  for (const p of chess.board().flat()) if (p) sum[p.color] += pieceValue[p.type]
  return sum
}

/** Pieces each color has captured, most valuable first. */
export function capturedBy(history: { color: Color; captured?: PieceSymbol }[]): Record<Color, PieceSymbol[]> {
  const out: Record<Color, PieceSymbol[]> = { w: [], b: [] }
  for (const m of history) if (m.captured) out[m.color].push(m.captured)
  for (const c of ['w', 'b'] as const) out[c].sort((a, b) => pieceValue[b] - pieceValue[a])
  return out
}
