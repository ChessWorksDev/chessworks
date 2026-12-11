import type { InputHTMLAttributes } from 'react'

export const inputClass =
  'h-11 w-full min-w-0 rounded-lg border border-gray-300 px-3 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none aria-[invalid=true]:border-red-600'

type Props = InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; help?: string; error?: string | null }

/** A labelled text input with optional help and an error read out with it. */
export function Field({ id, label, help, error, ...input }: Props) {
  const describedBy = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {help && (
        <p id={`${id}-help`} className="mt-0.5 text-sm text-ink-muted">
          {help}
        </p>
      )}
      <input id={id} className={`${inputClass} mt-1.5`} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
