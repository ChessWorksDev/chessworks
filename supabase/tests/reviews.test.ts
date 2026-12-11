// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { testDb } from './db.ts'

let t: Awaited<ReturnType<typeof testDb>>
let ana: string, ben: string, cat: string

async function game(white: string, black: string, status: 'completed' | 'active') {
  const { rows } = await t.db.query<{ id: string }>(
    `insert into games (white_id, black_id, rated, status, initial_ms, increment_ms, current_fen, white_clock_ms, black_clock_ms,
       white_rating, black_rating, expires_at, result)
     values ($1, $2, false, $3, 600000, 0, 'x', 600000, 600000, 100, 100, now() + interval '1 hour', $4) returning id`,
    [white, black, status, status === 'completed' ? '1-0' : null],
  )
  return rows[0].id
}
const save = (who: string, gameId: string, data = '[{"grade":"best"}]') =>
  t.as(who, `insert into game_reviews (game_id, analysis_data, white_accuracy, black_accuracy) values ($1, $2, 91.5, 40)`, [gameId, data])

beforeEach(async () => {
  t = await testDb()
  ana = await t.signUp('a@x.invalid', { username: 'Ana' })
  ben = await t.signUp('b@x.invalid', { username: 'Ben' })
  cat = await t.signUp('c@x.invalid', { username: 'Cat' })
})

describe('saved reviews', () => {
  it('players save and read only their own review of a finished game', async () => {
    const g = await game(ana, ben, 'completed')
    await save(ana, g)
    await save(ben, g)
    const mine = await t.as<{ user_id: string; white_accuracy: string }>(ana, 'select user_id, white_accuracy from game_reviews')
    expect(mine).toEqual([{ user_id: ana, white_accuracy: '91.5' }])
    expect(await t.as(cat, 'select * from game_reviews')).toEqual([])
    // Saving again replaces it.
    await t.as(ana, `update game_reviews set white_accuracy = 50 where game_id = $1`, [g])
    await expect(save(ana, g)).rejects.toThrow(/duplicate key/)
  })

  it("can't save for other people's games, unfinished games, other users or as a guest", async () => {
    const done = await game(ana, ben, 'completed')
    const live = await game(ana, ben, 'active')
    await expect(save(cat, done)).rejects.toThrow(/row-level security/)
    await expect(save(ana, live)).rejects.toThrow(/row-level security/)
    await expect(
      t.as(ana, `insert into game_reviews (game_id, user_id, analysis_data) values ($1, $2, '[]')`, [done, ben]),
    ).rejects.toThrow(/row-level security/)
    await expect(t.as(null, 'select * from game_reviews')).rejects.toThrow(/permission denied/)
    await expect(save(ana, done, '{"not":"a list"}')).rejects.toThrow(/check constraint/)
  })
})
