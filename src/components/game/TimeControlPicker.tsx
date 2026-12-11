import { useState } from 'react'
import { CUSTOM_LIMITS, customTimeControl, label, presets, type TimeControl } from '../../features/chess/timeControls'

/** `onChange(null)` while the custom input is invalid. */
type Props = { value: TimeControl | null; onChange: (tc: TimeControl | null) => void }

const same = (a: TimeControl, b: TimeControl | null) => a.initialMs === b?.initialMs && a.incrementMs === b.incrementMs

export function TimeControlPicker({ value, onChange }: Props) {
  const isPreset = presets.some((g) => g.controls.some((c) => same(c, value)))
  const [custom, setCustom] = useState(!isPreset)
  const [minutes, setMinutes] = useState(String((value?.initialMs ?? 600_000) / 60_000))
  const [increment, setIncrement] = useState(String((value?.incrementMs ?? 0) / 1000))
  const [error, setError] = useState('')

  function applyCustom(min: string, inc: string) {
    const result = customTimeControl(Number(min), Number(inc))
    setError(typeof result === 'string' ? result : '')
    onChange(typeof result === 'string' ? null : result)
  }

  const chip = (active: boolean) =>
    `h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-brand-600 ${
      active ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'
    }`

  return (
    <fieldset>
      <legend className="text-sm font-semibold">Time control</legend>
      <div className="mt-2 space-y-3">
        {presets.map(({ category, controls }) => (
          <div key={category}>
            <p className="mb-1 text-xs font-semibold tracking-wide text-ink-muted uppercase">{category}</p>
            <div className="grid grid-cols-4 gap-2">
              {controls.map((tc) => (
                <button
                  key={label(tc)}
                  type="button"
                  aria-pressed={!custom && same(tc, value)}
                  className={chip(!custom && same(tc, value))}
                  onClick={() => {
                    setCustom(false)
                    setError('')
                    onChange(tc)
                  }}
                >
                  {label(tc)}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-ink-muted uppercase">Custom</p>
          <button
            type="button"
            aria-pressed={custom}
            className={`${chip(custom)} w-full`}
            onClick={() => {
              setCustom(true)
              applyCustom(minutes, increment)
            }}
          >
            Custom time
          </button>
          {custom && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-sm">
                Minutes per player
                <input
                  type="number"
                  inputMode="decimal"
                  min={CUSTOM_LIMITS.minMinutes}
                  max={CUSTOM_LIMITS.maxMinutes}
                  step="0.5"
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value)
                    applyCustom(e.target.value, increment)
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-300 px-3"
                />
              </label>
              <label className="text-sm">
                Increment (seconds)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={CUSTOM_LIMITS.maxIncrement}
                  value={increment}
                  onChange={(e) => {
                    setIncrement(e.target.value)
                    applyCustom(minutes, e.target.value)
                  }}
                  className="mt-1 h-10 w-full rounded-lg border border-gray-300 px-3"
                />
              </label>
              <p role="alert" className="col-span-2 min-h-5 text-sm text-red-700">
                {error}
              </p>
            </div>
          )}
        </div>
      </div>
    </fieldset>
  )
}
