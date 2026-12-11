import { useSyncExternalStore } from 'react'

export const boardThemes = {
  forest: { name: 'Forest', light: '#e9ecd9', dark: '#5f8f5a' },
  walnut: { name: 'Walnut', light: '#eed8b6', dark: '#a9794f' },
  harbor: { name: 'Harbor', light: '#dfe6ea', dark: '#7d97a8' },
  slate: { name: 'Slate', light: '#e4e4e0', dark: '#8b8f94' },
}
export type BoardTheme = keyof typeof boardThemes

export const pieceSets = { works: 'ChessWorks', classic: 'Classic' }
export type PieceSet = keyof typeof pieceSets

export type Settings = {
  boardTheme: BoardTheme
  pieceSet: PieceSet
  sound: boolean
  showLegalMoves: boolean
  highlightLastMove: boolean
  showCoordinates: boolean
  darkMode: boolean
}

export const defaultSettings: Settings = {
  boardTheme: 'forest',
  pieceSet: 'works',
  sound: true,
  showLegalMoves: true,
  highlightLastMove: true,
  showCoordinates: true,
  darkMode: false,
}

const KEY = 'chessworks.settings'
let current: Settings | undefined
const listeners = new Set<() => void>()

/** Keeps only known keys with valid values, so old or edited storage can't break the board. */
function sanitize(raw: unknown): Settings {
  const s = { ...defaultSettings }
  if (!raw || typeof raw !== 'object') return s
  const r = raw as Record<string, unknown>
  if (typeof r.boardTheme === 'string' && r.boardTheme in boardThemes) s.boardTheme = r.boardTheme as BoardTheme
  if (typeof r.pieceSet === 'string' && r.pieceSet in pieceSets) s.pieceSet = r.pieceSet as PieceSet
  for (const k of ['sound', 'showLegalMoves', 'highlightLastMove', 'showCoordinates', 'darkMode'] as const)
    if (typeof r[k] === 'boolean') s[k] = r[k]
  return s
}

export function getSettings(): Settings {
  if (current) return current
  try {
    current = sanitize(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    current = { ...defaultSettings }
  }
  return current
}

export function updateSettings(patch: Partial<Settings>) {
  current = sanitize({ ...getSettings(), ...patch })
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Storage blocked: settings last for this tab only.
  }
  applyDarkMode()
  listeners.forEach((l) => l())
}

/** Puts the page in dark mode when the setting is on (see `html.dark` in index.css). */
export function applyDarkMode() {
  document.documentElement.classList.toggle('dark', getSettings().darkMode)
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useSettings = () => useSyncExternalStore(subscribe, getSettings)
