import type { PieceSymbol } from 'chess.js'

/**
 * Difficulty levels. Each sets real Stockfish limits: `skill` is the UCI "Skill Level" (0-20, which makes
 * the engine pick weaker moves on purpose), `depth` caps the search, `movetimeMs` caps thinking time.
 * `blunderChance` is how often the bot plays a random legal move instead (beginners miss things).
 * `tolerance` (centipawns) is how far a personality may stray from the engine's chosen move.
 * Ratings are rough estimates for players, not measured Elo.
 */
export const levels = [
  { id: 1, name: 'Beginner', rating: 400, skill: 0, depth: 1, movetimeMs: 150, blunderChance: 0.2, tolerance: 150 },
  { id: 2, name: 'Casual', rating: 800, skill: 3, depth: 2, movetimeMs: 250, blunderChance: 0.08, tolerance: 100 },
  { id: 3, name: 'Intermediate', rating: 1200, skill: 6, depth: 4, movetimeMs: 400, blunderChance: 0.02, tolerance: 70 },
  { id: 4, name: 'Advanced', rating: 1600, skill: 10, depth: 7, movetimeMs: 600, blunderChance: 0, tolerance: 50 },
  { id: 5, name: 'Expert', rating: 2000, skill: 14, depth: 10, movetimeMs: 900, blunderChance: 0, tolerance: 35 },
  { id: 6, name: 'Master', rating: 2400, skill: 18, depth: 14, movetimeMs: 1300, blunderChance: 0, tolerance: 20 },
  { id: 7, name: 'Grandmaster', rating: 2800, skill: 20, depth: 20, movetimeMs: 2000, blunderChance: 0, tolerance: 0 },
] as const

export type Level = (typeof levels)[number]
export type LevelId = Level['id']
export const levelById = (id: LevelId) => levels.find((l) => l.id === id)!

export type Personality = 'balanced' | 'beginner' | 'aggressive' | 'defensive' | 'positional' | 'tactical'

export const personalityTraits: Record<Personality, string> = {
  balanced: 'Plays the engine’s choice at its level.',
  beginner: 'Simple moves, and often overlooks threats.',
  aggressive: 'Checks, captures and heading for your king. Keeps the queens on.',
  defensive: 'Castles early, keeps pawns around its king and trades down.',
  positional: 'Develops, takes the center, and avoids weak pawns.',
  tactical: 'Looks for forks, checks and winning captures.',
}

export type Bot = {
  id: string
  name: string
  level: LevelId
  personality: Personality
  description: string
  /** Avatar: a piece, Pip / Evil Pip, or the rook twins, on a colored tile. */
  avatar: { piece: PieceSymbol; color: string } | { pip: 'good' | 'evil'; color: string } | { twins: true; color: string }
}

export const bots: Bot[] = [
  {
    id: 'pebble',
    name: 'Pebble',
    level: 1,
    personality: 'beginner',
    description: 'Just learned how the pieces move. Leaves things hanging. A friendly first opponent.',
    avatar: { piece: 'p', color: '#7cb07a' },
  },
  {
    id: 'maple',
    name: 'Maple',
    level: 2,
    personality: 'balanced',
    description: 'Plays for fun after school. Knows the basics, still misses tactics.',
    avatar: { piece: 'n', color: '#c98b4f' },
  },
  {
    id: 'blaze',
    name: 'Blaze',
    level: 3,
    personality: 'aggressive',
    description: 'Charges at your king from move one. Loves checks and wild positions.',
    avatar: { piece: 'q', color: '#d9534f' },
  },
  {
    id: 'bastion',
    name: 'Bastion',
    level: 4,
    personality: 'defensive',
    description: 'Castles early, guards the king, and is happy to trade into a quiet ending.',
    avatar: { piece: 'r', color: '#5b7c99' },
  },
  {
    id: 'twins',
    name: 'Kyle & Carl',
    level: 5,
    personality: 'positional',
    description: 'The Castle twins: one rook, two heads. Kyle loves your mistakes, Carl feels terrible about them. Solid, patient chess.',
    avatar: { twins: true, color: '#3f4a5a' },
  },
  {
    id: 'pip',
    name: 'Pip',
    level: 6,
    personality: 'positional',
    description: 'Your game-review coach, now across the board. Plays clean, principled chess and rarely slips.',
    avatar: { pip: 'good', color: '#dcefdc' },
  },
  {
    id: 'evil-pip',
    name: 'Evil Pip',
    level: 7,
    personality: 'aggressive',
    description:
      "Pip's evil twin. Full-strength Stockfish, thinking up to two seconds a move, and when two moves are equally strong he picks the one that attacks your king. Good luck.",
    avatar: { pip: 'evil', color: '#2a1033' },
  },
]

/** A plain engine opponent at any level, for players who just want a difficulty. */
export function engineBot(level: LevelId): Bot {
  const l = levelById(level)
  return {
    id: `engine-${level}`,
    name: `Stockfish ${l.name}`,
    level,
    personality: level === 1 ? 'beginner' : 'balanced',
    description: `Stockfish at ${l.name} strength.`,
    avatar: { piece: 'k', color: '#57606a' },
  }
}
