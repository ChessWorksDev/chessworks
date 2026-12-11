import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js'
import { MATE_SCORE, type SearchResult } from '../../services/stockfish/engine'

export type Grade = 'brilliant' | 'best' | 'great' | 'good' | 'mistake' | 'miss' | 'blunder'
/** An engine line from the position before the move: its moves in SAN, and its eval for White. */
export type EngineLine = { san: string[]; eval: number }
export type ReviewedMove = {
  grade: Grade
  text: string
  bestSan: string | null
  /** The engine's best move (UCI), for the arrow on the board. */
  bestUci?: string | null
  /** Centipawns for White after the move; ±MATE_SCORE minus moves for a forced mate. */
  eval?: number
  /** 0 to 100: how close the move kept the mover's winning chances to the best move's (Lichess's formula). */
  accuracy?: number
  /** The engine's best and second-best lines from before the move. */
  lines?: EngineLine[]
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const MATED = MATE_SCORE - 1000 // scores beyond this are forced mates

/** Expected score (0 to 1) for a centipawn eval, from Lichess's accuracy curve. Mates count as ±10000. */
export const winChance = (cp: number) => 1 / (1 + Math.exp(-0.00368208 * Math.max(-10000, Math.min(10000, cp))))

/** Per-move accuracy from the drop in winning chances (0 to 1), as Lichess computes it. */
export const moveAccuracy = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-4.354 * loss) - 3.1669))

/** A game's accuracy per player: the average of their moves' accuracies, or null if they have none graded. */
export function gameAccuracy(history: Pick<Move, 'color'>[], reviews: (ReviewedMove | undefined)[]) {
  const of = (c: Color) => {
    const a = reviews.flatMap((r, i) => (history[i]?.color === c && r?.accuracy !== undefined ? [r.accuracy] : []))
    return a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null
  }
  return { w: of('w'), b: of('b') }
}

/** An eval for display: "+1.3", "−0.4", "M3" / "−M3" for forced mates, "#" once mated. */
export function formatEval(cp: number) {
  if (Math.abs(cp) > MATED) {
    const n = MATE_SCORE - Math.abs(cp)
    return n === 0 ? '#' : `${cp < 0 ? '−' : ''}M${n}`
  }
  return `${cp < 0 ? '−' : '+'}${(Math.abs(cp) / 100).toFixed(1)}`
}

const toMove = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

function material(chess: Chess, color: Color) {
  let sum = 0
  for (const p of chess.board().flat()) if (p) sum += p.color === color ? VALUE[p.type] : -VALUE[p.type]
  return sum
}

const bigger = (a: PieceSymbol | null, b: PieceSymbol) => (!a || VALUE[b] > VALUE[a] ? b : a)

/**
 * Plays an engine line from `fen` until the captures stop (6 plies at most) and returns `color`'s material then,
 * with the most valuable piece each side lost on the way.
 */
function settle(fen: string, pv: string[], color: Color) {
  const chess = new Chess(fen)
  let mine: PieceSymbol | null = null
  let theirs: PieceSymbol | null = null
  for (let i = 0; i < Math.min(pv.length, 6); i++) {
    let m: Move
    try {
      m = chess.move(toMove(pv[i]))
    } catch {
      break
    }
    if (m.captured) {
      if (m.color === color) theirs = bigger(theirs, m.captured)
      else mine = bigger(mine, m.captured)
    }
    if (i >= 1 && !m.captured && !m.promotion) break
  }
  return { balance: material(chess, color), mine, theirs }
}

/**
 * Material the mover leaves for the taking: the opponent's best capture, minus what they lose if the mover can
 * take back on that square, minus what the move itself captured. A one-capture exchange check, enough to spot
 * a piece offered on purpose.
 */
function offered(after: Chess, movedCapture: PieceSymbol | undefined) {
  let best = 0
  let piece: PieceSymbol | null = null
  for (const m of after.moves({ verbose: true })) {
    if (!m.captured) continue
    after.move(m)
    const recapture = after.moves({ verbose: true }).some((r) => r.to === m.to)
    after.undo()
    const gain = VALUE[m.captured] - (recapture ? VALUE[m.piece] : 0)
    if (gain > best) [best, piece] = [gain, m.captured]
  }
  return { value: best - (movedCapture ? VALUE[movedCapture] : 0), piece }
}

const san = (fen: string, uci: string | undefined) => {
  if (!uci) return null
  try {
    return new Chess(fen).move(toMove(uci)).san
  } catch {
    return null
  }
}

/** Up to 8 plies of an engine line, in SAN; stops at the first move that doesn't parse. */
function sanLine(fen: string, pv: string[]) {
  const chess = new Chess(fen)
  const out: string[] = []
  for (const uci of pv.slice(0, 8)) {
    try {
      out.push(chess.move(toMove(uci)).san)
    } catch {
      break
    }
  }
  return out
}

/**
 * Grades one move from two engine searches: of the position before it (MultiPV 2, mover to play) and of the
 * position after it (opponent to play; null once the game is over). Scores are centipawns for the side to move.
 */
export function reviewMove(fenBefore: string, uci: string, before: SearchResult, after: SearchResult | null): ReviewedMove {
  const chess = new Chess(fenBefore)
  const mover = chess.turn()
  const move = chess.move(toMove(uci))
  const fenAfter = chess.fen()
  const [top, second] = before.lines
  const bestUci = top?.pv[0] ?? before.bestMove ?? undefined
  const bestSan = san(fenBefore, bestUci)
  const isBest = bestUci === uci
  const bestScore = top?.score ?? 0
  const reply = after?.lines[0]
  const playedScore = chess.isCheckmate() ? MATE_SCORE : chess.isGameOver() ? 0 : isBest || !reply ? bestScore : -reply.score
  const loss = isBest ? 0 : Math.max(0, winChance(bestScore) - winChance(playedScore))

  const start = material(new Chess(fenBefore), mover)
  const played = settle(fenAfter, reply?.pv ?? [], mover)
  const best = settle(fenBefore, top?.pv ?? [], mover)
  const playedDelta = played.balance - start
  const bestDelta = best.balance - start
  const replySan = san(fenAfter, reply?.pv[0])
  const better = bestSan ? ` ${bestSan} was the move.` : ''
  const forWhite = (cp: number) => (mover === 'w' ? cp : -cp)
  const lines = before.lines.slice(0, 2).map((l) => ({ san: sanLine(fenBefore, l.pv), eval: forWhite(l.score) }))
  const r = (grade: Grade, text: string): ReviewedMove => ({
    grade,
    text,
    bestSan,
    bestUci: bestUci ?? null,
    eval: forWhite(playedScore),
    accuracy: Math.round(moveAccuracy(loss) * 10) / 10,
    lines,
  })

  if (!isBest && playedDelta <= -2 && bestDelta - playedDelta >= 2 && loss >= 0.1) {
    const what = played.mine ? `your ${NAME[played.mine]}` : 'material'
    return r('blunder', `Blunder! This loses ${what}${replySan ? `: ${replySan} wins it` : ''}.${better}`)
  }
  if (!isBest && playedScore <= -MATED && bestScore > -MATED) {
    const n = reply?.mate ? ` in ${reply.mate}` : ''
    return r('blunder', `Blunder! This lets your opponent checkmate you${n}${replySan ? `, starting with ${replySan}` : ''}.${better}`)
  }
  if (!isBest && top?.mate && top.mate > 0 && top.mate <= 3 && playedScore < MATED) {
    return r('miss', `Missed win! ${bestSan} forces checkmate in ${top.mate}.`)
  }
  if (!isBest && bestDelta >= 3 && bestDelta - playedDelta >= 3 && loss >= 0.05) {
    const what = best.theirs ? `their ${NAME[best.theirs]}` : 'material'
    return r('miss', `Missed chance! ${bestSan} wins ${what} for free.`)
  }
  if (loss >= 0.3) {
    return r('blunder', `Blunder! This throws away ${winChance(bestScore) > 0.7 ? 'your winning position' : 'the game'}.${better}`)
  }
  if (loss >= 0.08) {
    const why = winChance(bestScore) > 0.7 && winChance(playedScore) < 0.6 ? 'you lose most of your advantage' : 'your position gets worse'
    return r('mistake', `Mistake. After ${move.san} ${why}.${better}`)
  }
  if (isBest || loss <= 0.005) {
    // Brilliant: a real sacrifice, the only winning move, from a position that wasn't already won.
    const sac = offered(new Chess(fenAfter), move.captured)
    const onlyWin = second && second.score < 150 && winChance(second.score) <= winChance(playedScore) - 0.2
    if (sac.value >= 2 && sac.piece && playedScore >= 200 && onlyWin) {
      return r('brilliant', `Brilliant!! ${move.san} gives up a ${NAME[sac.piece]} on purpose, and it wins. Nothing else worked here!`)
    }
    if (chess.isCheckmate()) return r('best', `Checkmate! ${move.san} wins the game.`)
    if (move.captured) return r('best', `Best move! Taking the ${NAME[move.captured]} with ${move.san} was exactly right.`)
    return r('best', `Best move! ${move.san} is just what the engine would play.`)
  }
  if (loss <= 0.025) return r('great', `Great move! ${move.san} is nearly as strong as the best move${bestSan ? `, ${bestSan}` : ''}.`)
  return r('good', `Good move. ${move.san} is solid, but ${bestSan ?? 'another move'} was stronger.`)
}

/**
 * Reviews a whole game, one move at a time, reporting each as soon as it's graded.
 * `search` must return MultiPV 2 results. Stops early when `stopped()` turns true.
 */
export async function reviewGame(
  history: Move[],
  search: (fen: string) => Promise<SearchResult>,
  onMove: (index: number, review: ReviewedMove) => void,
  stopped: () => boolean,
) {
  let current = history.length ? await search(history[0].before) : null
  for (let i = 0; i < history.length && current; i++) {
    if (stopped()) return
    const m = history[i]
    const over = new Chess(m.after).isGameOver()
    const next = over ? null : await search(m.after)
    if (stopped()) return
    onMove(i, reviewMove(m.before, m.lan, current, next))
    current = next
  }
}
