import type { Color } from 'chess.js'
import type { RoomState } from './guestRooms.ts'

// Shared by the online Edge Function (games between accounts) and the browser.

export type OnlinePlayer = { id: string; username: string; avatar: string | null; rating: number }

/**
 * An account game. Same shape as a friend room's state (so the same client code plays it), plus who is playing,
 * whether it is rated, and the ratings after a rated game. `status` can also be 'aborted' (nobody started).
 */
export type OnlineState = RoomState & {
  rated: boolean
  accounts: Record<Color, OnlinePlayer>
  ratingAfter: Record<Color, number | null>
}
export type OnlineView = OnlineState & { you: Color }

export const gameTopic = (gameId: string) => `online-game:${gameId}`

/** Seconds each side has for its first move before the game is aborted (unrated, no result). */
export const FIRST_MOVE_SECONDS = 90
/** Minutes a challenge waits for an answer. */
export const CHALLENGE_MINUTES = 10
