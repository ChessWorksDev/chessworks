// Guest display names: shared by the browser and the guest-rooms Edge Function.
const ALLOWED = /^[A-Za-z0-9 _-]+$/

/** Returns an error message, or null when the name is acceptable. */
export function validateGuestName(raw: string): string | null {
  const name = raw.trim()
  if (name.length < 2) return 'Use at least 2 characters.'
  if (name.length > 20) return 'Use 20 characters or fewer.'
  if (!ALLOWED.test(name)) return 'Use letters, numbers, spaces, - or _ only.'
  return null
}
