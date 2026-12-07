import { useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from './IconButton'

export function NumberField({ label, value, min, max, decimal = false, onChange }: {
  label: string; value: number; min?: number; max?: number; decimal?: boolean; onChange(value: number): boolean | void
}) {
  return <label className="field">
    <span>{label}</span>
    <input key={value} type="number" defaultValue={value} min={min} max={max} step={decimal ? 'any' : 1}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      onBlur={(event) => {
        const input = event.currentTarget
        const entered = decimal ? input.valueAsNumber : Math.round(input.valueAsNumber)
        const next = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, entered))
        const accepted = Number.isFinite(next) && (next === value || onChange(next) !== false)
        input.value = String(accepted ? next : value)
      }}
    />
  </label>
}

export function Popup({ title, anchor, children, className = '' }: {
  title: string
  anchor(open: () => void): ReactNode
  children(close: () => void): ReactNode
  className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const close = () => dialog.current?.close()
  return <>
    {anchor(() => dialog.current?.showModal())}
    <dialog ref={dialog} className={'popup ' + className} aria-labelledby={titleId}
      onClick={(event) => { if (event.target === dialog.current) close() }}>
      <div className="popup-content">
        <header><h2 id={titleId}>{title}</h2><IconButton icon={X} label="Cerrar ventana" onClick={close} /></header>
        {children(close)}
      </div>
    </dialog>
  </>
}
