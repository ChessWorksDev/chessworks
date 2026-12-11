import { avatarGroups } from '../../features/account/profile'
import { Avatar } from '../ui/Avatar'

/** Radio group of the built-in avatars in sections, plus "none" (first letter of the name). */
export function AvatarPicker({ name, value, onChange, legend = 'Avatar' }: { name: string; value: string | null; onChange: (v: string | null) => void; legend?: string }) {
  const groups = [{ name: '', options: [{ value: null as string | null, label: 'No avatar (first letter)' }] }, ...avatarGroups]
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      {groups.map((group) => (
        <div key={group.name} className="mt-2">
          {group.name && <p className="text-xs font-semibold text-ink-muted">{group.name}</p>}
          <div className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2">
            {group.options.map((option) => (
              <label
                key={option.value ?? 'none'}
                className="grid cursor-pointer place-items-center rounded-full p-0.5 ring-brand-700 has-checked:ring-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600"
              >
                <input type="radio" name="avatar" className="sr-only" checked={value === option.value} onChange={() => onChange(option.value)} aria-label={option.label} />
                <Avatar name={name || '?'} avatar={option.value} className="size-13" />
              </label>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  )
}
