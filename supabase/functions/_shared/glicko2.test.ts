// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { glicko2, rateGame, START } from './glicko2.ts'

describe('Glicko-2', () => {
  it("matches the worked example in Glickman's paper", () => {
    const r = glicko2({ rating: 1500, rd: 200, vol: 0.06 }, [
      { opponent: { rating: 1400, rd: 30, vol: 0.06 }, score: 1 },
      { opponent: { rating: 1550, rd: 100, vol: 0.06 }, score: 0 },
      { opponent: { rating: 1700, rd: 300, vol: 0.06 }, score: 0 },
    ])
    expect(r.rating).toBeCloseTo(1464.06, 1)
    expect(r.rd).toBeCloseTo(151.52, 1)
    expect(r.vol).toBeCloseTo(0.05999, 4)
  })

  it('moves two new players apart by the same amount, and never below the floor', () => {
    const higher = { ...START, rating: 400 }
    const { w, b } = rateGame(higher, { ...START, rating: 400 }, 1)
    expect(w.rating - 400).toBeCloseTo(400 - b.rating, 6)
    expect(w.rating).toBeGreaterThan(500) // provisional players move a lot
    expect(w.rd).toBeLessThan(350)

    const floored = rateGame(START, START, 0)
    expect(floored.w.rating).toBe(100)
    expect(floored.b.rating).toBeGreaterThan(100)
  })

  it('gives a draw against a much stronger player a gain', () => {
    const { w, b } = rateGame({ rating: 800, rd: 80, vol: 0.06 }, { rating: 1600, rd: 80, vol: 0.06 }, 0.5)
    expect(w.rating).toBeGreaterThan(800)
    expect(b.rating).toBeLessThan(1600)
  })
})
