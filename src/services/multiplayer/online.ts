import type { ColorPreference } from '../../components/game/ColorChoice'
import type { TimeControl } from '../../features/chess/timeControls'
import { supabase } from '../supabase/client'
import { createRoomsClient, type RoomsCall } from './guestRooms'

// Talks to the "online" Edge Function: matchmaking, challenges and account games.
// The signed-in player's access token goes with every call; the server works out who they are from it.

const env = import.meta.env
export const onlineUrl: string = env.VITE_SUPABASE_URL ? `${env.VITE_SUPABASE_URL.replace(/\/$/, '')}/functions/v1/online` : ''

const noTokens = { get: () => null, set: () => {} }
async function accessToken(): Promise<Record<string, string>> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** Game actions (state, move, resign, draws, abort) take `{ roomId: gameId }`, so RoomGame can play account games too. */
export const callOnline: RoomsCall = createRoomsClient(onlineUrl, (...a) => fetch(...a), noTokens, accessToken)

type Reply<T> = Promise<T>
const raw = callOnline as unknown as (action: string, body?: Record<string, unknown>) => Promise<unknown>

export type SeekReply = { gameId?: string; waiting?: boolean; waitingSince?: number }
export const seek = (tc: TimeControl, rated: boolean) => raw('seek', { ...tc, rated }) as Reply<SeekReply>
export const unseek = () => raw('unseek') as Reply<object>

export const challenge = (to: string, tc: TimeControl, rated: boolean, color: ColorPreference) =>
  raw('challenge', { to, ...tc, rated, color }) as Reply<{ challengeId: string }>
export const acceptChallenge = (challengeId: string) => raw('accept-challenge', { challengeId }) as Reply<{ gameId: string }>
export const declineChallenge = (challengeId: string) => raw('decline-challenge', { challengeId }) as Reply<object>
export const cancelChallenge = (challengeId: string) => raw('cancel-challenge', { challengeId }) as Reply<object>
