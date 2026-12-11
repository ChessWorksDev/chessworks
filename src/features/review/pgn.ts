import { Chess, type Move } from 'chess.js'

export type ParsedGame = { history: Move[]; players: { w: string; b: string } }

/** Reads a PGN into moves and player names, or explains what's wrong with it. */
export function parsePgn(pgn: string): ParsedGame | string {
  const chess = new Chess()
  try {
    chess.loadPgn(pgn.trim())
  } catch {
    return "That doesn't look like a valid PGN. Check the moves and try again."
  }
  const history = chess.history({ verbose: true })
  if (!history.length) return 'That PGN has no moves to review.'
  const h = chess.getHeaders()
  const name = (v: string | undefined, fallback: string) => (v && v !== '?' ? v : fallback)
  return { history, players: { w: name(h.White, 'White'), b: name(h.Black, 'Black') } }
}
