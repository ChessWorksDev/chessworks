// Glicko-2 (Mark Glickman, http://www.glicko.net/glicko/glicko2.pdf). ChessWorks rates after every rated game,
// treating each game as its own rating period, as most chess sites do.
// shortcut: RD does not grow while a player is away; add time-based RD decay if inactive players' ratings matter.

export type Rating = { rating: number; rd: number; vol: number }

export const START: Rating = { rating: 100, rd: 350, vol: 0.06 }
/** Ratings never go below the starting rating, so new players can't sink further. */
export const RATING_FLOOR = 100
const RD_MIN = 50
const SCALE = 173.7178
const TAU = 0.5
const EPSILON = 1e-6

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI))

/** One rating period for `player`. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export function glicko2(player: Rating, results: { opponent: Rating; score: number }[]): Rating {
  const mu = (player.rating - 1500) / SCALE
  const phi = player.rd / SCALE
  if (!results.length) return { ...player, rd: Math.min(350, Math.sqrt(phi * phi + player.vol * player.vol) * SCALE) }

  const terms = results.map(({ opponent, score }) => {
    const gj = g(opponent.rd / SCALE)
    const e = 1 / (1 + Math.exp(-gj * (mu - (opponent.rating - 1500) / SCALE)))
    return { gj, e, score }
  })
  const v = 1 / terms.reduce((sum, { gj, e }) => sum + gj * gj * e * (1 - e), 0)
  const improvement = terms.reduce((sum, { gj, e, score }) => sum + gj * (score - e), 0)
  const delta = v * improvement

  // New volatility: solve f(x) = 0 with the Illinois algorithm (step 5 of the paper).
  const a = Math.log(player.vol * player.vol)
  const f = (x: number) => {
    const ex = Math.exp(x)
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (TAU * TAU)
  }
  let A = a
  let B: number
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v)
  else {
    let k = 1
    while (f(a - k * TAU) < 0) k++
    B = a - k * TAU
  }
  let fA = f(A)
  let fB = f(B)
  while (Math.abs(B - A) > EPSILON) {
    const C = A + ((A - B) * fA) / (fB - fA)
    const fC = f(C)
    if (fC * fB <= 0) {
      A = B
      fA = fB
    } else fA /= 2
    B = C
    fB = fC
  }
  const vol = Math.exp(A / 2)

  const phiStar = Math.sqrt(phi * phi + vol * vol)
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v)
  const muNew = mu + phiNew * phiNew * improvement
  return { rating: muNew * SCALE + 1500, rd: phiNew * SCALE, vol }
}

/** New ratings for both players after one rated game. `whiteScore`: 1, 0.5 or 0. */
export function rateGame(white: Rating, black: Rating, whiteScore: number): { w: Rating; b: Rating } {
  const clamp = (r: Rating): Rating => ({ rating: Math.max(RATING_FLOOR, r.rating), rd: Math.min(350, Math.max(RD_MIN, r.rd)), vol: r.vol })
  return {
    w: clamp(glicko2(white, [{ opponent: black, score: whiteScore }])),
    b: clamp(glicko2(black, [{ opponent: white, score: 1 - whiteScore }])),
  }
}
