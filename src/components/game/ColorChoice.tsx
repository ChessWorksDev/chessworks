import type { Color } from 'chess.js'

export type ColorPreference = Color | 'random'

/** White / Random / Black toggle used when setting up a game. */
export function ColorChoice({ value, onChange }: { value: ColorPreference; onChange: (c: ColorPreference) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Play as</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(['w', 'random', 'b'] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            className={`h-10 rounded-lg border text-sm font-semibold ${
              value === c ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'
            }`}
          >
            {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
