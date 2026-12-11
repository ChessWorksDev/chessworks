/** Rated / Casual toggle for games between accounts. */
export function RatedChoice({ value, onChange }: { value: boolean; onChange: (rated: boolean) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Game type</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {[true, false].map((rated) => (
          <button
            key={String(rated)}
            type="button"
            aria-pressed={value === rated}
            onClick={() => onChange(rated)}
            className={`h-10 rounded-lg border text-sm font-semibold ${
              value === rated ? 'border-brand-700 bg-brand-700 text-white' : 'border-gray-300 bg-white hover:bg-gray-50'
            }`}
          >
            {rated ? 'Rated' : 'Casual'}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-ink-muted">{value ? 'Changes your rating.' : "Doesn't change your rating."}</p>
    </fieldset>
  )
}
