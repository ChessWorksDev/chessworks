// Shared class recipes so <button> and <Link> look identical.

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

const buttonVariants = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800',
  secondary: 'border border-gray-300 bg-white text-ink hover:bg-gray-50',
  ghost: 'text-ink hover:bg-gray-100',
  inverse: 'bg-white text-brand-800 hover:bg-brand-50',
  outlineInverse: 'border border-white/40 text-white hover:bg-white/10',
}

const buttonSizes = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-base',
}

export function buttonClass(
  variant: keyof typeof buttonVariants = 'primary',
  size: keyof typeof buttonSizes = 'md',
) {
  return `${buttonBase} ${buttonVariants[variant]} ${buttonSizes[size]}`
}

export const cardClass = 'rounded-xl border border-gray-200 bg-white shadow-sm'
