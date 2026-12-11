import { avatarSrc } from '../../features/account/profile'

/** A built-in portrait, or the name's first letter. Decorative: the name is always shown beside it. */
export function Avatar({ name, avatar, className = 'size-9' }: { name: string; avatar?: string | null; className?: string }) {
  const src = avatarSrc(avatar)
  if (src) return <img src={src} alt="" aria-hidden="true" loading="lazy" className={`shrink-0 rounded-full object-cover ${className}`} />
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-brand-100 font-bold text-brand-800 ${className}`} aria-hidden="true">
      {name[0]?.toUpperCase()}
    </span>
  )
}
