import type { Color, PieceSymbol } from 'chess.js'
import type { PieceSet } from '../../stores/settings'

// Original ChessWorks piece artwork, drawn on a 45x45 grid. Shapes are filled; "detail" strokes
// use the opposite tone so both colors read clearly on every board theme.
const plinth = 'M11.5 36h22a1.5 1.5 0 0 1 1.5 1.5V39H10v-1.5a1.5 1.5 0 0 1 1.5-1.5z'

const shapes: Record<PieceSymbol, { body: string[]; detail?: string; circles?: [number, number, number][] }> = {
  p: {
    body: ['M18 22h9l-1 2c2.5 3 4 7 4.5 12h-16c.5-5 2-9 4.5-12z', plinth],
    circles: [[22.5, 15.5, 5]],
  },
  r: {
    body: ['M13 9h4v3h3.5V9h4v3H28V9h4v6.5l-3 2.5v12l3 2.5V36H13v-3.5l3-2.5V18l-3-2.5z', plinth],
    detail: 'M16 18h13M16 30h13',
  },
  n: {
    body: [
      'M14 36c0-5 2-8.5 5.5-12-2 .5-4 1-5.5 2-1 .7-2.5.5-3.2-.6-.8-1.2-.6-2.5.3-3.6L16 14c1-1.5 2.5-3 4.5-3.8L22 6.5l2 3.2c5 .8 8.5 5.5 9 12.5.4 5-.5 9.5-1 13.8z',
      plinth,
    ],
    detail: 'M25 11.5c3.5 2 5.5 6 6 11M17.5 16.5h.01',
  },
  b: {
    body: [
      'M22.5 11c-5 4-7 8-6 12.5.6 2.4 2.2 3.5 2.5 4.5h7c.3-1 1.9-2.1 2.5-4.5 1-4.5-1-8.5-6-12.5z',
      'M18 28h9v3h-9z',
      'M18.5 31c-1 2-3 3.5-5.5 5h19c-2.5-1.5-4.5-3-5.5-5z',
      plinth,
    ],
    detail: 'M25 15.5l-4.5 5',
    circles: [[22.5, 8.5, 2.4]],
  },
  q: {
    body: [
      'M12.5 33c.5-4 .5-8-1.5-13.5l5.5 6 .5-9.5 4 8.5 1.5-10 1.5 10 4-8.5.5 9.5 5.5-6c-2 5.5-2 9.5-1.5 13.5z',
      'M12.5 33h20v3h-20z',
      plinth,
    ],
    circles: [
      [11, 18, 2],
      [17, 14.5, 2],
      [22.5, 12, 2],
      [28, 14.5, 2],
      [34, 18, 2],
    ],
  },
  k: {
    body: [
      'M13 33c-2-4-3.5-8-1.5-11.5 2.5-4 8-3 11 2 3-5 8.5-6 11-2 2 3.5.5 7.5-1.5 11.5z',
      'M22.5 23.5c-3-3.5-3.5-7.5 0-10.5 3.5 3 3 7 0 10.5z',
      'M13 33h19v3H13z',
      plinth,
    ],
    detail: 'M22.5 5v6M19.5 8h6',
  },
}

const glyphs: Record<PieceSymbol, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

/** One chess piece. Fills its parent; sized by the parent square. */
export function Piece({ type, color, set }: { type: PieceSymbol; color: Color; set: PieceSet }) {
  if (set === 'classic') {
    return (
      <span
        className={`grid size-full select-none place-items-center leading-none text-[10cqw] ${
          color === 'w'
            ? 'text-white [-webkit-text-stroke:2.5px_#1f2328] [paint-order:stroke_fill]'
            : 'text-[#1f2328]'
        } drop-shadow-sm`}
        aria-hidden="true"
      >
        {glyphs[type]}
        {'︎'}
      </span>
    )
  }

  const { body, detail, circles } = shapes[type]
  const fill = color === 'w' ? '#fafaf7' : '#2a2e33'
  const line = color === 'w' ? '#1f2328' : '#0d0f11'
  const accent = color === 'w' ? '#1f2328' : '#e8e8e3'
  return (
    <svg viewBox="0 0 45 45" className="size-full drop-shadow-sm" aria-hidden="true">
      <g fill={fill} stroke={line} strokeWidth={1.5} strokeLinejoin="round">
        {body.map((d) => (
          <path key={d} d={d} />
        ))}
        {circles?.map(([cx, cy, r]) => (
          <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />
        ))}
      </g>
      {detail && (
        // The king's cross sits outside the body, so it uses the outline color to show on any square.
        <path d={detail} fill="none" stroke={type === 'k' ? line : accent} strokeWidth={type === 'k' ? 2.5 : 1.5} strokeLinecap="round" />
      )}
    </svg>
  )
}
