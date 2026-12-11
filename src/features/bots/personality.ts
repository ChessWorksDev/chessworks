import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { MATE_SCORE, type SearchResult } from '../../services/stockfish/engine'
import { other, pieceValue } from '../chess/rules'
import type { Personality } from './bots'

const FILES = 'abcdefgh'
const fileOf = (sq: Square) => FILES.indexOf(sq[0])
const rankOf = (sq: Square) => Number(sq[1])
const distance = (a: Square, b: Square) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)))

function kingZone(king: Square): Square[] {
  const out: Square[] = []
  for (let df = -1; df <= 1; df++)
    for (let dr = -1; dr <= 1; dr++) {
      const f = fileOf(king) + df
      const r = rankOf(king) + dr
      if (f >= 0 && f < 8 && r >= 1 && r <= 8) out.push(`${FILES[f]}${r}` as Square)
    }
  return out
}

/** Doubled plus isolated pawns for one side. */
function pawnWeaknesses(chess: Chess, color: Color) {
  const counts = Array<number>(8).fill(0)
  for (const sq of chess.findPiece({ type: 'p', color })) counts[fileOf(sq)]++
  let weak = 0
  counts.forEach((n, f) => {
    if (n > 1) weak += n - 1
    if (n > 0 && !counts[f - 1] && !counts[f + 1]) weak += n
  })
  return weak
}

export const parseUci = (uci: string) => ({
  from: uci.slice(0, 2) as Square,
  to: uci.slice(2, 4) as Square,
  promotion: (uci[4] as PieceSymbol | undefined) || undefined,
})

export type MoveFeatures = {
  check: boolean
  captured: number
  castle: boolean
  /** How much closer the moved piece gets to the enemy king (squares). */
  kingApproach: number
  /** Change in enemy king-zone squares we attack. */
  kingZoneAttacks: number
  develops: boolean
  center: boolean
  shieldPawnPush: boolean
  queenTrade: boolean
  evenTrade: boolean
  /** Change in our doubled + isolated pawns (positive = worse). */
  pawnWeaknessDelta: number
  rookOpenFile: boolean
  /** Enemy pieces worth 3+ (or the king) the moved piece attacks afterwards. */
  forkTargets: number
  /** Moved piece is attacked and undefended afterwards. */
  hanging: boolean
}

/** Facts about a move, read from the position with chess.js. Throws on an illegal move. */
export function moveFeatures(fen: string, uci: string): MoveFeatures {
  const chess = new Chess(fen)
  const me = chess.turn()
  const them = other(me)
  const enemyKing = chess.findPiece({ type: 'k', color: them })[0]
  const myKing = chess.findPiece({ type: 'k', color: me })[0]
  const zone = kingZone(enemyKing)
  const zoneBefore = zone.filter((sq) => chess.isAttacked(sq, me)).length
  const weakBefore = pawnWeaknesses(chess, me)

  const m = chess.move(parseUci(uci))
  const backRank = me === 'w' ? 1 : 8
  const kingSide = fileOf(myKing) >= 5
  const queenSide = fileOf(myKing) <= 2

  let forkTargets = 0
  for (const row of chess.board())
    for (const p of row)
      if (p && p.color === them && (p.type === 'k' || pieceValue[p.type] >= 3) && chess.attackers(p.square, me).includes(m.to))
        forkTargets++

  return {
    check: chess.inCheck(),
    captured: m.captured ? pieceValue[m.captured] : 0,
    castle: m.isKingsideCastle() || m.isQueensideCastle(),
    kingApproach: m.piece === 'k' ? 0 : distance(m.from, enemyKing) - distance(m.to, enemyKing),
    kingZoneAttacks: zone.filter((sq) => chess.isAttacked(sq, me)).length - zoneBefore,
    develops: (m.piece === 'n' || m.piece === 'b') && rankOf(m.from) === backRank,
    center: ['d4', 'e4', 'd5', 'e5'].includes(m.to),
    shieldPawnPush:
      m.piece === 'p' &&
      rankOf(myKing) === backRank &&
      ((kingSide && fileOf(m.from) >= 5) || (queenSide && fileOf(m.from) <= 2)),
    queenTrade: m.piece === 'q' && m.captured === 'q',
    evenTrade: !!m.captured && m.piece !== 'p' && pieceValue[m.captured] === pieceValue[m.piece],
    pawnWeaknessDelta: pawnWeaknesses(chess, me) - weakBefore,
    rookOpenFile: m.piece === 'r' && !chess.findPiece({ type: 'p', color: me }).some((sq) => sq[0] === m.to[0]),
    forkTargets,
    hanging: m.piece !== 'k' && chess.isAttacked(m.to, them) && !chess.isAttacked(m.to, me),
  }
}

/** Personality preference for a move, in centipawns. Documented weights; 0 for balanced. */
export function personalityBonus(personality: Personality, f: MoveFeatures, fullmove: number): number {
  switch (personality) {
    case 'aggressive':
      return (
        (f.check ? 30 : 0) +
        (f.captured ? 10 : 0) +
        f.kingApproach * 8 +
        f.kingZoneAttacks * 12 +
        (f.queenTrade ? -50 : 0) +
        (f.evenTrade ? -15 : 0)
      )
    case 'defensive':
      return (f.castle ? 45 : 0) + (f.shieldPawnPush ? -35 : 0) + (f.evenTrade ? 20 : 0) + (f.queenTrade ? 40 : 0) + (f.hanging ? -30 : 0)
    case 'positional':
      return (
        (f.develops && fullmove <= 12 ? 25 : 0) +
        (f.center ? 20 : 0) +
        (f.castle ? 25 : 0) +
        f.pawnWeaknessDelta * -25 +
        (f.rookOpenFile ? 15 : 0)
      )
    case 'tactical':
      return (f.forkTargets >= 2 ? 45 : 0) + (f.check ? 15 : 0) + (f.captured ? 10 + f.captured * 3 : 0)
    case 'beginner':
      // Grabs material and gives checks without much thought.
      return (f.captured ? 25 + f.captured * 5 : 0) + (f.check ? 15 : 0)
    case 'balanced':
      return 0
  }
}

type ChooseArgs = {
  fen: string
  result: SearchResult
  level: { blunderChance: number; tolerance: number }
  personality: Personality
  rng?: () => number
}

/**
 * Picks the bot's move (UCI). Steps:
 * 1. With the level's blunder chance, a random legal move (beginner bots miss things).
 * 2. Balanced bots, forced mates and single candidates: Stockfish's own move (already weakened by Skill Level).
 * 3. Otherwise: among candidates whose score is within `tolerance` of Stockfish's move, the one with the
 *    highest score + personality bonus.
 */
export function chooseMove({ fen, result, level, personality, rng = Math.random }: ChooseArgs): string | null {
  const legal = new Chess(fen).moves({ verbose: true })
  if (legal.length === 0) return null
  const randomMove = () => legal[Math.floor(rng() * legal.length)].lan
  if (rng() < level.blunderChance) return randomMove()

  const best = result.bestMove
  if (!best) return randomMove()
  const anchor = result.lines.find((l) => l.pv[0] === best) ?? result.lines[0]
  if (personality === 'balanced' || !anchor || Math.abs(anchor.score) > MATE_SCORE - 1000) return best

  const fullmove = Number(fen.split(' ')[5]) || 1
  let pick = best
  let pickValue = -Infinity
  for (const line of result.lines) {
    if (Math.abs(line.score - anchor.score) > level.tolerance) continue
    const value = line.score + personalityBonus(personality, moveFeatures(fen, line.pv[0]), fullmove)
    if (value > pickValue) {
      pick = line.pv[0]
      pickValue = value
    }
  }
  return pick
}
