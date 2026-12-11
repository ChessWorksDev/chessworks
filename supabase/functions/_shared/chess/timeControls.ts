export type TimeControl = { initialMs: number; incrementMs: number }
export type Category = 'Bullet' | 'Blitz' | 'Rapid' | 'Classical'

const t = (min: number, inc: number): TimeControl => ({ initialMs: min * 60_000, incrementMs: inc * 1000 })

export const presets: { category: Category; controls: TimeControl[] }[] = [
  { category: 'Bullet', controls: [t(1, 0), t(2, 1)] },
  { category: 'Blitz', controls: [t(3, 0), t(3, 2), t(5, 0), t(5, 3)] },
  { category: 'Rapid', controls: [t(10, 0), t(10, 5), t(15, 10)] },
]

/** "5+3", or "0.5+0" for 30 seconds. */
export function label({ initialMs, incrementMs }: TimeControl) {
  return `${initialMs / 60_000}+${incrementMs / 1000}`
}

/** PGN TimeControl tag, e.g. "300+3". */
export const pgnTag = ({ initialMs, incrementMs }: TimeControl) => `${initialMs / 1000}+${incrementMs / 1000}`

/** Category by estimated game length (start time + 40 increments), as most sites do. */
export function category({ initialMs, incrementMs }: TimeControl): Category {
  const est = (initialMs + 40 * incrementMs) / 1000
  if (est < 180) return 'Bullet'
  if (est < 480) return 'Blitz'
  if (est < 1500) return 'Rapid'
  return 'Classical'
}

export const CUSTOM_LIMITS = { minMinutes: 0.5, maxMinutes: 180, maxIncrement: 60 }

/** Validates custom input; returns an error message or the time control. */
export function customTimeControl(minutes: number, increment: number): TimeControl | string {
  const { minMinutes, maxMinutes, maxIncrement } = CUSTOM_LIMITS
  if (!Number.isFinite(minutes) || minutes < minMinutes || minutes > maxMinutes)
    return `Minutes must be between ${minMinutes} and ${maxMinutes}.`
  if (!Number.isInteger(increment) || increment < 0 || increment > maxIncrement)
    return `Increment must be a whole number from 0 to ${maxIncrement}.`
  // Whole seconds only, so clocks and PGN tags stay exact.
  if (!Number.isInteger(minutes * 60)) return 'Minutes must be a whole number of seconds (e.g. 0.5, 2.25).'
  return t(minutes, increment)
}
