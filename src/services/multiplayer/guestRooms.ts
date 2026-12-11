import { roomTopic, type RoomState, type RoomView } from '../../../supabase/functions/_shared/guestRooms.ts'
import { supabase } from '../supabase/client'

// Talks to the guest-rooms Edge Function. Everything about a room is decided by the server.

const env = import.meta.env
/** Empty when no backend is configured; friend rooms then say so instead of pretending to work. */
export const roomsUrl: string =
  env.VITE_GUEST_ROOMS_URL || (env.VITE_SUPABASE_URL ? `${env.VITE_SUPABASE_URL.replace(/\/$/, '')}/functions/v1/guest-rooms` : '')

// Per tab (sessionStorage), so two tabs are two different guests, and a reload keeps your seat.
const TOKEN_KEY = 'chessworks.guestToken'
const ROOM_KEY = 'chessworks.room'

function read(key: string) {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, value)
  } catch {
    /* storage blocked: the session lasts until this page is closed */
  }
}

export type SavedRoom = { roomId: string; code?: string }
export const savedRoom = (): SavedRoom | null => {
  try {
    return JSON.parse(read(ROOM_KEY) ?? 'null')
  } catch {
    return null
  }
}
export const saveRoom = (room: SavedRoom | null) => write(ROOM_KEY, room && JSON.stringify(room))

export class RoomsError extends Error {
  status: number
  state?: RoomView
  constructor(message: string, status: number, state?: RoomView) {
    super(message)
    this.status = status
    this.state = state
  }
}

export type RoomsCall = (action: string, body?: Record<string, unknown>) => Promise<{ state: RoomView; code?: string }>

type TokenStore = { get: () => string | null; set: (token: string) => void }
const tabTokens: TokenStore = { get: () => read(TOKEN_KEY), set: (t) => write(TOKEN_KEY, t) }

/** `auth` adds headers per request (the account's access token for online games). */
export function createRoomsClient(
  url = roomsUrl,
  fetchImpl: typeof fetch = (...a) => fetch(...a),
  tokens = tabTokens,
  auth: () => Promise<Record<string, string>> = async () => ({}),
): RoomsCall {
  return async (action, body = {}) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(await auth()) }
    const token = tokens.get()
    if (token) headers['x-guest-token'] = token
    if (env.VITE_SUPABASE_PUBLISHABLE_KEY) headers.apikey = env.VITE_SUPABASE_PUBLISHABLE_KEY
    let res: Response
    try {
      res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify({ action, ...body }) })
    } catch {
      throw new RoomsError("Can't reach the ChessWorks server. Check your connection.", 0)
    }
    const data = await res.json().catch(() => ({}))
    if (data.token) tokens.set(data.token)
    if (!res.ok) throw new RoomsError(data.error ?? `Server error (${res.status}).`, res.status, data.state)
    return data
  }
}

export const callRooms = createRoomsClient()

/**
 * Calls onState with every new state of a room: pushed over Supabase Realtime when available,
 * plus polling as a fallback (and the only channel for the local dev server).
 */
export function watchRoom<S extends RoomState = RoomState>(
  roomId: string,
  you: RoomView['you'],
  onState: (s: S & { you: RoomView['you'] }) => void,
  onError: (e: RoomsError) => void,
  call = callRooms,
  topic = roomTopic(roomId),
) {
  let live = false
  let stopped = false
  const poll = () =>
    call('state', { roomId }).then(
      (r) => !stopped && onState(r.state as S & { you: RoomView['you'] }),
      (e: RoomsError) => !stopped && onError(e),
    )

  const channel = supabase
    ?.channel(topic)
    .on('broadcast', { event: 'state' }, ({ payload }) => onState({ ...(payload as S), you }))
    .subscribe((status) => {
      live = status === 'SUBSCRIBED'
      if (live) void poll() // catch anything sent before the subscription was ready
    })

  let timer: ReturnType<typeof setTimeout>
  const loop = () => {
    timer = setTimeout(async () => {
      await poll()
      if (!stopped) loop()
    }, live ? 10_000 : channel ? 3_000 : 1_000)
  }
  loop()
  const wake = () => document.visibilityState === 'visible' && void poll()
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)

  return {
    refresh: poll,
    stop() {
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
      if (channel) void supabase?.removeChannel(channel)
    },
  }
}
