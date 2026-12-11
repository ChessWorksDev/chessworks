import type { Color } from 'chess.js'
import type { GameOutcome } from './chess/rules.ts'
import type { TimeControl } from './chess/timeControls.ts'

// Shared by the guest-rooms Edge Function and the browser.

// 'aborted' is for account games only (see online.ts).
export type RoomStatus = 'waiting' | 'ready' | 'active' | 'completed' | 'expired' | 'aborted'

/** What every participant may see. No session ids, tokens or code hashes. */
export type RoomState = {
  roomId: string
  status: RoomStatus
  version: number
  players: Record<Color, string | null>
  timeControl: TimeControl
  fen: string
  pgn: string
  moveCount: number
  /** Clock values at turnStartedAt (epoch ms); null turnStartedAt means stopped. */
  clock: { w: number; b: number; turnStartedAt: number | null }
  serverNow: number
  drawOffer: Color | null
  drawDeclinedBy: Color | null
  outcome: GameOutcome | null
  expiresAt: number
}

/** RoomState as returned to one player, with their color. */
export type RoomView = RoomState & { you: Color }

// No I, L, O, 0 or 1, which are easy to misread. 31^8 ≈ 8.5e11 codes.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8

export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const isValidCode = (code: string) => code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c))
/** "ABCD-EFGH" */
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** Where the room channel broadcasts state; the room id is unguessable and only given to its players. */
export const roomTopic = (roomId: string) => `guest-room:${roomId}`

/** Minutes a room waits for an opponent, and for White's first move once both have joined. */
export const WAITING_MINUTES = 30
export const FIRST_MOVE_MINUTES = 10
