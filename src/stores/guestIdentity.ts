import { useSyncExternalStore } from 'react'
import { validateGuestName } from '../../supabase/functions/_shared/guestName.ts'

// Guest display name, kept on this device. Friend rooms send it to the server with each room.
const KEY = 'chessworks.guestName'
export { validateGuestName }

export function randomGuestName() {
  const n = crypto.getRandomValues(new Uint16Array(1))[0] % 10000
  return `Guest${String(n).padStart(4, '0')}`
}

let current: string | undefined
const listeners = new Set<() => void>()

function store(name: string) {
  try {
    localStorage.setItem(KEY, name)
  } catch {
    // Storage blocked (private mode, school policy): the name lasts for this tab only.
  }
}

export function getGuestName(): string {
  if (current) return current
  let saved: string | null = null
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    /* storage unavailable */
  }
  current = saved && !validateGuestName(saved) ? saved : randomGuestName()
  if (current !== saved) store(current)
  return current
}

export function setGuestName(raw: string) {
  const error = validateGuestName(raw)
  if (error) throw new Error(error)
  current = raw.trim()
  store(current)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useGuestName() {
  return useSyncExternalStore(subscribe, getGuestName)
}
