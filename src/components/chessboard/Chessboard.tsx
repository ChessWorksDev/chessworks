import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { boardThemes, useSettings } from '../../stores/settings'
import { pieceName } from '../../features/chess/rules'
import { Piece } from './Piece'

export type BoardMove = { from: Square; to: Square; promotion?: PieceSymbol }

type Props = {
  fen: string
  orientation?: Color
  /** Which side the user may move. Only the side to move can actually move. */
  movable?: Color | 'both' | 'none'
  lastMove?: { from: Square; to: Square } | null
  onMove?: (move: BoardMove) => void
  label?: string
  /** Shown in the top corner of one square, e.g. a move grade in a review. */
  badge?: { square: Square; node: ReactNode } | null
  /** An arrow drawn over the board, e.g. the engine's best move. */
  arrow?: { from: Square; to: Square } | null
}

const FILES = 'abcdefgh'

/** Display position (row 0 = top) <-> square, for the given orientation. */
/** A jagged three-way crack through a square: top left, right, bottom left. Together they cover it all. */
const SHARDS = [
  'polygon(0 0, 60% 0, 45% 35%, 55% 50%, 0 60%)',
  'polygon(60% 0, 100% 0, 100% 100%, 70% 100%, 60% 70%, 55% 50%, 45% 35%)',
  'polygon(0 60%, 55% 50%, 60% 70%, 70% 100%, 0 100%)',
]

function squareAt(row: number, col: number, orientation: Color): Square {
  return (orientation === 'w' ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1)) as Square
}
function displayPos(sq: Square, orientation: Color) {
  const file = FILES.indexOf(sq[0])
  const rank = Number(sq[1])
  return orientation === 'w' ? { row: 8 - rank, col: file } : { row: rank - 1, col: 7 - file }
}

export function Chessboard({ fen, orientation = 'w', movable = 'none', lastMove, onMove, label = 'Chessboard', badge, arrow }: Props) {
  const settings = useSettings()
  const theme = boardThemes[settings.boardTheme]
  const boardRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const dragMoved = useRef(false)
  // The last move made by dragging: it is already in place, so it must not slide in.
  const [droppedMove, setDroppedMove] = useState('')

  // Selection and promotion belong to one position; a new fen clears them without an effect.
  const [sel, setSel] = useState<{ fen: string; sq: Square } | null>(null)
  const [promo, setPromo] = useState<{ fen: string; from: Square; to: Square } | null>(null)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number; wasSelected: boolean } | null>(null)
  const selected = sel?.fen === fen ? sel.sq : null
  const promotion = promo?.fen === fen ? promo : null

  const { board, dests, promotions, checkSquare, mated } = useMemo(() => {
    const chess = new Chess(fen)
    const dests = new Map<Square, Square[]>()
    const promotions = new Set<string>()
    const turn = chess.turn()
    if (movable === 'both' || movable === turn) {
      for (const m of chess.moves({ verbose: true })) {
        dests.set(m.from, [...(dests.get(m.from) ?? []), m.to])
        if (m.promotion) promotions.add(m.from + m.to)
      }
    }
    let checkSquare: Square | null = null
    if (chess.inCheck()) checkSquare = chess.findPiece({ type: 'k', color: turn })[0] ?? null
    return { board: chess.board(), dests, promotions, checkSquare, mated: chess.isCheckmate() }
  }, [fen, movable])

  const pieceOn = (sq: Square) => board[8 - Number(sq[1])][FILES.indexOf(sq[0])]

  // Squares to slide pieces in from (the move, plus the rook when castling). Skipped for drag-drops.
  const slides = useMemo(() => {
    const map = new Map<Square, Square>()
    if (!lastMove || droppedMove === lastMove.from + lastMove.to) return map
    map.set(lastMove.to, lastMove.from)
    const p = board[8 - Number(lastMove.to[1])][FILES.indexOf(lastMove.to[0])]
    const fileDiff = FILES.indexOf(lastMove.to[0]) - FILES.indexOf(lastMove.from[0])
    if (p?.type === 'k' && Math.abs(fileDiff) === 2) {
      const r = lastMove.to[1]
      if (fileDiff > 0) map.set(`f${r}` as Square, `h${r}` as Square)
      else map.set(`d${r}` as Square, `a${r}` as Square)
    }
    return map
  }, [lastMove, board, droppedMove])

  function tryMove(from: Square, to: Square, viaDrag: boolean) {
    if (!dests.get(from)?.includes(to)) return false
    if (promotions.has(from + to)) {
      setPromo({ fen, from, to })
      return true
    }
    setDroppedMove(viaDrag ? from + to : '')
    setSel(null)
    onMove?.({ from, to })
    return true
  }

  function pointToSquare(e: PointerEvent): Square | null {
    const rect = boardRef.current!.getBoundingClientRect()
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * 8)
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * 8)
    return row >= 0 && row < 8 && col >= 0 && col < 8 ? squareAt(row, col, orientation) : null
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || promotion) return
    const sq = pointToSquare(e)
    if (!sq) return
    if (selected && tryMove(selected, sq, false)) return
    if (!dests.has(sq)) return setSel(null)
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = boardRef.current!.getBoundingClientRect()
    dragMoved.current = false
    setDrag({ from: sq, x: e.clientX - rect.left, y: e.clientY - rect.top, wasSelected: selected === sq })
    setSel({ fen, sq })
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag || !ghostRef.current) return
    const rect = boardRef.current!.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    if (Math.hypot(x - drag.x, y - drag.y) > 4) dragMoved.current = true
    ghostRef.current.style.left = `${x}px`
    ghostRef.current.style.top = `${y}px`
    ghostRef.current.style.visibility = 'visible'
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!drag) return
    const sq = pointToSquare(e)
    if (sq && sq !== drag.from) tryMove(drag.from, sq, true)
    else if (sq === drag.from && !dragMoved.current && drag.wasSelected) setSel(null)
    setDrag(null)
  }

  // Keyboard path: Enter/Space on a square button (click events with detail 0).
  function onKeyboardSelect(sq: Square) {
    if (promotion) return
    if (selected && tryMove(selected, sq, false)) return
    setSel(dests.has(sq) && selected !== sq ? { fen, sq } : null)
  }

  const targets = selected ? (dests.get(selected) ?? []) : []
  const squares = Array.from({ length: 64 }, (_, i) => {
    const row = Math.floor(i / 8)
    const col = i % 8
    const sq = squareAt(row, col, orientation)
    const dark = (FILES.indexOf(sq[0]) + Number(sq[1])) % 2 === 1
    const piece = pieceOn(sq)
    const isTarget = targets.includes(sq)
    const from = slides.get(sq)
    let slideStyle: CSSProperties | undefined
    if (from && piece) {
      const a = displayPos(from, orientation)
      slideStyle = { '--dx': `${(a.col - col) * 100}%`, '--dy': `${(a.row - row) * 100}%` } as CSSProperties
    }
    const highlighted = settings.highlightLastMove && lastMove && (lastMove.from === sq || lastMove.to === sq)

    return (
      <button
        key={sq}
        type="button"
        tabIndex={movable === 'none' ? -1 : 0}
        aria-label={`${sq}${piece ? `, ${pieceName(piece.color, piece.type)}` : ''}${selected === sq ? ', selected' : ''}`}
        onClick={(e) => e.detail === 0 && onKeyboardSelect(sq)}
        className="relative focus-visible:z-20 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-sky-500"
        style={{ background: dark ? theme.dark : theme.light }}
      >
        {highlighted && <span className="absolute inset-0 bg-yellow-300/45" />}
        {selected === sq && <span className="absolute inset-0 bg-yellow-300/65" />}
        {checkSquare === sq && (
          <span className="absolute inset-0 bg-[radial-gradient(circle,rgba(220,38,38,.95)_0%,rgba(220,38,38,.55)_40%,transparent_72%)]" />
        )}
        {settings.showCoordinates && col === 0 && (
          <span
            className="absolute top-[3%] left-[5%] text-[2.6cqw] leading-none font-bold"
            style={{ color: dark ? theme.light : theme.dark }}
          >
            {sq[1]}
          </span>
        )}
        {settings.showCoordinates && row === 7 && (
          <span
            className="absolute right-[5%] bottom-[3%] text-[2.6cqw] leading-none font-bold"
            style={{ color: dark ? theme.light : theme.dark }}
          >
            {sq[0]}
          </span>
        )}
        {piece && drag?.from !== sq && (
          <span
            key={slideStyle ? fen : 'still'}
            className={`absolute inset-[4%] ${slideStyle || (checkSquare === sq && mated) ? 'z-10' : ''} ${slideStyle ? 'motion-safe:animate-[cw-slide_170ms_ease-out]' : ''}`}
            style={slideStyle}
          >
            {checkSquare === sq && mated ? (
              // Checkmate: the king topples, then cracks into three shards.
              <span className="king-fall absolute inset-0">
                {SHARDS.map((clip, i) => (
                  <span key={i} className={`king-shard king-shard-${i + 1} absolute inset-0`} style={{ clipPath: clip }}>
                    <Piece type={piece.type} color={piece.color} set={settings.pieceSet} />
                  </span>
                ))}
              </span>
            ) : (
              <span className={`absolute inset-0 ${checkSquare === sq ? 'king-shake' : ''}`}>
                <Piece type={piece.type} color={piece.color} set={settings.pieceSet} />
              </span>
            )}
          </span>
        )}
        {badge?.square === sq && <span className="pointer-events-none absolute top-[2%] right-[2%] z-30 size-[42%]">{badge.node}</span>}
        {isTarget && settings.showLegalMoves && (
          <span
            className={`pointer-events-none absolute inset-0 ${
              piece ? 'bg-[radial-gradient(transparent_56%,rgba(0,0,0,.2)_58%)]' : 'm-auto size-[30%] rounded-full bg-black/20'
            }`}
          />
        )}
      </button>
    )
  })

  const dragPiece = drag && pieceOn(drag.from)

  return (
    <div
      ref={boardRef}
      role="group"
      aria-label={label}
      className="@container relative aspect-square w-full touch-none overflow-hidden rounded-md shadow-md select-none"
      onPointerDown={movable === 'none' ? undefined : onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    >
      <div className="grid size-full grid-cols-8 grid-rows-8">{squares}</div>
      {arrow && <Arrow {...arrow} orientation={orientation} />}

      {dragPiece && (
        <div
          ref={ghostRef}
          className="pointer-events-none absolute z-30 size-[12.5%] -translate-x-1/2 -translate-y-1/2 scale-110"
          style={{ left: drag.x, top: drag.y }}
        >
          <Piece type={dragPiece.type} color={dragPiece.color} set={settings.pieceSet} />
        </div>
      )}

      {promotion && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-black/40" role="dialog" aria-label="Choose promotion piece">
          <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 shadow-xl">
            <p className="text-sm font-semibold">Promote to</p>
            <div className="flex gap-1">
              {(['q', 'r', 'b', 'n'] as const).map((t) => {
                const color = pieceOn(promotion.from)?.color ?? 'w'
                return (
                  <button
                    key={t}
                    type="button"
                    aria-label={pieceName(color, t)}
                    className="@container size-[min(16cqw,4.5rem)] rounded-lg p-1 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-600"
                    onClick={() => {
                      setPromo(null)
                      setSel(null)
                      onMove?.({ from: promotion.from, to: promotion.to, promotion: t })
                    }}
                  >
                    <Piece type={t} color={color} set={settings.pieceSet} />
                  </button>
                )
              })}
            </div>
            <button type="button" className="text-sm text-ink-muted underline" onClick={() => setPromo(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** A translucent green arrow between two squares' centers, in an 8×8 grid of 100-unit squares. */
function Arrow({ from, to, orientation }: { from: Square; to: Square; orientation: Color }) {
  const a = displayPos(from, orientation)
  const b = displayPos(to, orientation)
  const [x1, y1, x2, y2] = [a.col * 100 + 50, a.row * 100 + 50, b.col * 100 + 50, b.row * 100 + 50]
  const len = Math.hypot(x2 - x1, y2 - y1)
  // Stop the shaft short of the head, which ends a little before the target's center.
  const end = (t: number) => [x1 + ((x2 - x1) * t) / len, y1 + ((y2 - y1) * t) / len]
  const [hx, hy] = end(len - 8)
  const [sx, sy] = end(len - 44)
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  return (
    <svg viewBox="0 0 800 800" className="pointer-events-none absolute inset-0 z-20 size-full" aria-hidden="true" data-testid="board-arrow">
      <g fill="#15803d" stroke="#15803d" opacity="0.75">
        <line x1={x1} y1={y1} x2={sx} y2={sy} strokeWidth="20" strokeLinecap="round" />
        <polygon
          points="0,-30 44,0 0,30"
          transform={`translate(${hx - 44 * Math.cos((angle * Math.PI) / 180)} ${hy - 44 * Math.sin((angle * Math.PI) / 180)}) rotate(${angle})`}
          stroke="none"
        />
      </g>
    </svg>
  )
}
