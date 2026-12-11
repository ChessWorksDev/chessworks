import { useSyncExternalStore } from 'react'
import { supabase } from '../services/supabase/client'
import { auth, type AuthState } from './auth'

// Friends, challenges and notifications for the signed-in player. Updates arrive over Supabase Realtime,
// with a refresh every 30 seconds as a fallback. The same timer tells the server this tab is open (presence).

export type Relation = 'friend' | 'incoming' | 'outgoing' | 'blocked'
export type Person = {
  id: string
  username: string
  avatar_url: string | null
  rating: number
  rating_deviation: number
  relation: Relation
  online: boolean
}
export type Challenge = {
  id: string
  from_id: string
  to_id: string
  initial_ms: number
  increment_ms: number
  rated: boolean
  color: 'w' | 'b' | 'random'
  status: string
  expires_at: string
}
export type Notification = {
  id: number
  kind: 'friend_request' | 'friend_accepted' | 'challenge' | 'challenge_accepted' | 'challenge_declined'
  actor_id: string | null
  challenge_id: string | null
  game_id: string | null
  read_at: string | null
  created_at: string
}
export type PublicName = { username: string; avatar_url: string | null }

export type SocialState = {
  loaded: boolean
  error: string | null
  people: Person[]
  /** Pending challenges, sent and received. */
  challenges: Challenge[]
  notifications: Notification[]
  /** Usernames and avatars of everyone mentioned above. */
  names: Record<string, PublicName>
  /** A game a friend just started by accepting your challenge: the app opens it. */
  startedGame: string | null
}

const empty: SocialState = { loaded: false, error: null, people: [], challenges: [], notifications: [], names: {}, startedGame: null }
let state = empty
const listeners = new Set<() => void>()
const set = (patch: Partial<SocialState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

let me: string | null = null
let timer: ReturnType<typeof setInterval> | undefined
let channel: ReturnType<NonNullable<typeof supabase>['channel']> | undefined
let startedAt = 0

async function refresh() {
  const db = supabase
  const id = me
  if (!db || !id) return
  const [people, challenges, notifications] = await Promise.all([
    db.rpc('friends_overview'),
    db.from('challenges').select('*').eq('status', 'pending').gt('expires_at', new Date().toISOString()),
    db.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
  ])
  if (me !== id) return
  const error = people.error ?? challenges.error ?? notifications.error
  if (error) return set({ error: "Couldn't load your friends and notifications. Retrying…" })

  const list = (people.data ?? []) as Person[]
  const names: Record<string, PublicName> = { ...state.names }
  for (const p of list) names[p.id] = { username: p.username, avatar_url: p.avatar_url }
  const notes = (notifications.data ?? []) as Notification[]
  const pending = (challenges.data ?? []) as Challenge[]
  const missing = [...new Set([...notes.map((n) => n.actor_id), ...pending.flatMap((c) => [c.from_id, c.to_id])])].filter(
    (x): x is string => Boolean(x) && !names[x!] && x !== id,
  )
  if (missing.length) {
    const { data } = await db.from('profiles').select('id, username, avatar_url').in('id', missing)
    for (const p of (data ?? []) as (PublicName & { id: string })[]) names[p.id] = { username: p.username, avatar_url: p.avatar_url }
  }
  // A friend accepted our challenge since this tab opened: open the game.
  const accepted = notes.find((n) => n.kind === 'challenge_accepted' && !n.read_at && Date.parse(n.created_at) > startedAt - 60_000)
  set({
    loaded: true,
    error: null,
    people: list,
    challenges: pending,
    notifications: notes,
    names,
    startedGame: accepted?.game_id ?? state.startedGame,
  })
}

function start(userId: string) {
  me = userId
  startedAt = Date.now()
  const beat = () => void supabase?.rpc('heartbeat').then(() => {}, () => {})
  beat()
  void refresh()
  timer = setInterval(() => {
    beat()
    void refresh()
  }, 30_000)
  const changed = () => void refresh()
  channel = supabase
    ?.channel(`social:${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges', filter: `to_id=eq.${userId}` }, changed)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges', filter: `from_id=eq.${userId}` }, changed)
    .subscribe()
}

function stop() {
  me = null
  clearInterval(timer)
  if (channel) void supabase?.removeChannel(channel)
  channel = undefined
  set(empty)
}

let lastUser: string | null = null
function follow(a: AuthState) {
  const id = a.status === 'signedIn' ? (a.user?.id ?? null) : null
  if (id === lastUser) return
  lastUser = id
  if (me) stop()
  if (id) start(id)
}
auth.subscribe(() => follow(auth.get()))
follow(auth.get())

/** Runs a database function, refreshes, and turns errors into a plain message. */
async function act(fn: string, args: Record<string, unknown>) {
  const result = await supabase?.rpc(fn, args)
  if (result?.error) throw new Error(result.error.message)
  await refresh()
}

export const social = {
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  refresh,
  sendRequest: (id: string) => act('send_friend_request', { target: id }),
  respond: (id: string, accept: boolean) => act('respond_friend_request', { requester: id, accept }),
  remove: (id: string) => act('remove_friend', { other: id }),
  block: (id: string) => act('block_player', { other: id }),
  unblock: (id: string) => act('unblock_player', { other: id }),
  async markAllRead() {
    if (!supabase || !me || !state.notifications.some((n) => !n.read_at)) return
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
    await refresh()
  },
  /** Called once the app has opened a started game. */
  async openedGame(gameId: string) {
    set({ startedGame: null })
    await supabase?.from('notifications').update({ read_at: new Date().toISOString() }).eq('game_id', gameId).is('read_at', null)
  },
}

export function useSocial() {
  return useSyncExternalStore(social.subscribe, social.get)
}

export const unreadCount = (s: SocialState) => s.notifications.filter((n) => !n.read_at).length
