/** A row of public.profiles. Public data only: emails live in Supabase Auth, never here. */
export type Profile = {
  id: string
  username: string
  avatar_url: string | null
  rating: number
  rating_deviation: number
  games_played: number
  wins: number
  losses: number
  draws: number
  created_at: string
}

// Same rules as the checks in supabase/migrations/20261211000000_profiles.sql.
const USERNAME = /^[A-Za-z0-9_-]{3,20}$/
const RESERVED = /^(guest|admin|chessworks|moderator|mod_|staff)/i

export function validateUsername(raw: string): string | null {
  const name = raw.trim()
  if (name.length < 3) return 'Use at least 3 characters.'
  if (name.length > 20) return 'Use 20 characters or fewer.'
  if (!USERNAME.test(name)) return 'Use letters, numbers, - or _ only (no spaces).'
  if (RESERVED.test(name)) return 'That name is reserved. Pick another.'
  return null
}

export const MIN_PASSWORD = 8

// Built-in avatars: 25 illustrated portraits and 25 chess pieces, public/avatars/<kind>-<letter>.webp (a to y).
// Stored as "avatar:<kind>-<letter>", which fits the database check '^avatar:[a-z]+-[a-z]+$'.
// No uploads, so nothing to moderate. Unknown values (like the old "avatar:knight-green") show the first letter.
// The letters are the files' places in the original artwork, so saved avatars keep meaning the same picture.
const LETTERS = [...'abcdefghijklmnopqrstuvwxy']
const pieceLetters = {
  king: ['ao', 'hr'],
  queen: ['k', 'dpx'],
  rook: ['ciu', 'n'],
  bishop: ['eq', 'jv'],
  knight: ['gm', 'bt'],
  pawn: ['swy', 'fl'],
} // [white, black]

const option = (kind: string, letter: string, label: string) => ({ value: `avatar:${kind}-${letter}`, label })

/** The avatar picker's sections: portraits, then each piece from king to pawn, white before black. */
export const avatarGroups = [
  { name: 'Portraits', options: LETTERS.map((l, i) => option('portrait', l, `Portrait ${i + 1}`)) },
  ...Object.entries(pieceLetters).map(([piece, [white, black]]) => ({
    name: `${piece[0].toUpperCase()}${piece.slice(1)}s`,
    options: [
      ...[...white].map((l, i) => option('piece', l, `White ${piece} ${i + 1}`)),
      ...[...black].map((l, i) => option('piece', l, `Black ${piece} ${i + 1}`)),
    ],
  })),
]
const builtIn = new Set(avatarGroups.flatMap((g) => g.options.map((o) => o.value)))

/** The image for a built-in avatar, or null for none or an unknown value. */
export function avatarSrc(value: string | null | undefined) {
  return value && builtIn.has(value) ? `${import.meta.env.BASE_URL}avatars/${value.slice('avatar:'.length)}.webp` : null
}

export function winRate(p: Pick<Profile, 'games_played' | 'wins'>) {
  return p.games_played ? Math.round((p.wins / p.games_played) * 100) : null
}

// Accounts have no email (school inboxes can be monitored or blocked), but Supabase Auth signs in by email.
// Each username gets a private placeholder on a reserved domain that can never receive mail.
// Anything with an @ is used as typed, so accounts made with a real email can still log in.
export const loginEmail = (login: string) => (login.includes('@') ? login.trim() : `${login.trim().toLowerCase()}@players.chessworks.invalid`)
