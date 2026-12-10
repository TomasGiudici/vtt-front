import type { PdfValue } from './models'
import { buttonChecked, hasNativeAppearance, type SheetWidget } from './sheetWidgets'

export function SheetControl({ item, value, edit }: {
  item: SheetWidget
  value?: PdfValue
  edit(value: PdfValue): void
}) {
  const { annotation, field, style } = item
  const canEdit = !field.readonly && !annotation.readOnly
  const native = hasNativeAppearance(item)
  const props = { 'aria-label': field.name, style }
  const text = typeof value === 'string' ? value : ''

  if (field.kind === 'checkbox' || field.kind === 'radio') {
    if (native && !canEdit) return null
    const option = annotation.buttonValue ?? annotation.exportValue
    const checked = buttonChecked(item, value)
    const className = 'sheet-widget sheet-toggle' + (native ? ' sheet-toggle-native' : '')
    return <input {...props} className={className} type={field.kind} checked={checked} disabled={!canEdit}
      onChange={event => {
        if (field.kind === 'checkbox') edit(event.target.checked)
        else if (option !== undefined) edit(option)
      }} />
  }

  if (native) return text && !annotation.password ? <span className="sr-only">{field.name}: {text}</span> : null
  if (field.kind === 'select' || field.kind === 'options') {
    const entries = field.options?.map(key => ({
      key,
      label: annotation.options?.find(entry => entry.exportValue === key || entry.displayValue === key)?.displayValue ?? key,
    })) ?? []
    const selected = (key: string) => {
      if (entries.some(entry => entry.key === key)) return key
      const label = annotation.options?.find(entry => entry.exportValue === key)?.displayValue
      return entries.find(entry => entry.key === label)?.key ?? ''
    }
    if (!canEdit) {
      const keys = Array.isArray(value) ? value : [text]
      const labels = keys.map(key => entries.find(entry => entry.key === selected(key))?.label ?? key)
      if (field.kind === 'options') return <textarea {...props} className="sheet-widget sheet-multiline" readOnly value={labels.join('\n')} />
      return <div {...props} className="sheet-widget sheet-choice-value" title={labels.join(', ')}>{labels.join(', ')}</div>
    }
    return <select {...props} className="sheet-widget sheet-choice" multiple={field.multiple} size={field.kind === 'options' ? 3 : undefined}
      value={field.multiple ? Array.isArray(value) ? value.map(selected).filter(Boolean) : [] : selected(text)}
      onChange={event => edit(field.multiple ? Array.from(event.target.selectedOptions, choice => choice.value) : event.target.value)}>
      {!field.multiple && <option value="" />}
      {entries.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
    </select>
  }

  return field.multiline
    ? <textarea {...props} className="sheet-widget sheet-multiline" readOnly={!canEdit}
      maxLength={field.maxLength} value={text} onChange={event => edit(event.target.value)} />
    : <input {...props} className="sheet-widget" type={annotation.password ? 'password' : 'text'} readOnly={!canEdit}
      maxLength={field.maxLength} value={text} onChange={event => edit(event.target.value)} />
}
