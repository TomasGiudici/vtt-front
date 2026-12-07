import type { ButtonHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon
  label: string
  pressed?: boolean
}

export function IconButton({ icon: Icon, label, pressed, className = '', ...props }: Props) {
  return <button
    type="button" className={'icon-button ' + className} title={label} aria-label={label}
    aria-pressed={pressed} {...props}
  ><Icon size={17} strokeWidth={1.75} aria-hidden="true" /></button>
}
