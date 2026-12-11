import { useSyncExternalStore } from 'react'

const subscribe = (change: () => void) => {
  window.addEventListener('online', change)
  window.addEventListener('offline', change)
  return () => {
    window.removeEventListener('online', change)
    window.removeEventListener('offline', change)
  }
}

/** Tells the player when the device loses its connection, and what still works. */
export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  if (online) return null
  return (
    <p role="status" className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900">
      You're offline. Bots and games on this device still work; online games, friends and saving will reconnect when you're back.
    </p>
  )
}
