import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/TextLayer.css'
import type { PdfField, PdfValue, Sheet } from './models'

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
export const pdfOptions = { isEvalSupported: false, enableXfa: false }
export type PdfDocument = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>
type Widget = {
  subtype: string; fieldName: string; rect: number[]; buttonValue?: string
  exportValue?: string; hidden?: boolean; readOnly?: boolean; textAlignment?: number
  defaultAppearanceData?: { fontSize?: number }
  options?: { exportValue: string; displayValue: string }[]
}
type SheetWidget = { widget: Widget; field: PdfField; style: CSSProperties }

function Overlay({ item, value, edit }: { item: SheetWidget; value: PdfValue | undefined; edit(value: PdfValue): void }) {
  const { field, widget, style } = item
  const disabled = field.readonly || widget.readOnly
  const text = typeof value === 'string' ? value : ''
  const props = { 'aria-label': field.name, disabled, style }
  if (field.kind === 'checkbox') {
    return <input {...props} className="sheet-widget sheet-check" type="checkbox" checked={value === true} onChange={(event) => edit(event.target.checked)} />
  }
  if (field.kind === 'radio') {
    const option = widget.buttonValue ?? widget.exportValue
    if (!option) return null
    return <input {...props} className="sheet-widget sheet-check" type="radio" checked={text === option} onChange={() => edit(option)} />
  }
  if (field.kind === 'select' || field.kind === 'options') {
    const entries = field.options?.map((key) => ({ key,
      label: widget.options?.find((entry) => entry.exportValue === key || entry.displayValue === key)?.displayValue ?? key,
    })) ?? []
    const selected = (key: string) => {
      if (entries.some((entry) => entry.key === key)) return key
      const option = widget.options?.find((entry) => entry.exportValue === key)
      return entries.find((entry) => entry.key === option?.displayValue)?.key ?? ''
    }
    return <select {...props} className="sheet-widget" multiple={field.multiple} size={field.kind === 'options' ? 3 : undefined}
      value={field.multiple ? Array.isArray(value) ? value.map(selected).filter(Boolean) : [] : selected(text)}
      onChange={(event) => edit(field.multiple ? Array.from(event.target.selectedOptions, (choice) => choice.value) : event.target.value)}>
      {!field.multiple && <option value="" />}
      {entries.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
    </select>
  }
  return field.multiline
    ? <textarea {...props} className="sheet-widget sheet-multiline" maxLength={field.maxLength} value={text} onChange={(event) => edit(event.target.value)} />
    : <input {...props} className="sheet-widget" type="text" maxLength={field.maxLength} value={text} onChange={(event) => edit(event.target.value)} />
}

export function SheetPage({ pdf, pageNumber, width, fields, values, edit, target, activate }: {
  pdf: PdfDocument; pageNumber: number; width: number; fields: Map<string, PdfField>; values: Sheet['values']
  edit(name: string, value: PdfValue): void; target: HTMLElement | null; activate(page: number): void
}) {
  const page = useRef<HTMLElement>(null)
  const [near, setNear] = useState(pageNumber === 1)
  const [height, setHeight] = useState(0)
  const [widgets, setWidgets] = useState<SheetWidget[]>([])
  const [widgetError, setWidgetError] = useState(false)
  useEffect(() => {
    if (!page.current || !target) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: target, rootMargin: '600px 0px' })
    const active = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) activate(pageNumber) },
      { root: target, threshold: 0, rootMargin: '-20% 0px -79% 0px' })
    observer.observe(page.current)
    active.observe(page.current)
    return () => { observer.disconnect(); active.disconnect() }
  }, [target, pageNumber, activate])
  useEffect(() => {
    let current = true
    const load = async () => {
      const source = await pdf.getPage(pageNumber)
      const scale = width / source.getViewport({ scale: 1 }).width
      const viewport = source.getViewport({ scale })
      if (!current) return
      setHeight(viewport.height)
      if (!near) return
      const annotations = await source.getAnnotations({ intent: 'display' }) as unknown as Widget[]
      if (!current) return
      setWidgets(annotations.flatMap((widget) => {
        const field = fields.get(widget.fieldName)
        if (widget.subtype !== 'Widget' || widget.hidden || !field || !widget.rect) return []
        const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(widget.rect)
        const boxHeight = Math.abs(y2 - y1)
        const fontSize = widget.defaultAppearanceData?.fontSize
        const style: CSSProperties = {
          left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: boxHeight,
          fontSize: fontSize ? Math.min(fontSize * scale, boxHeight * 0.85) : field.multiline ? 11 * scale : Math.min(13 * scale, boxHeight * 0.76),
          textAlign: widget.textAlignment === 1 ? 'center' : widget.textAlignment === 2 ? 'right' : 'left',
        }
        return [{ widget, field, style }]
      }))
    }
    void load().catch(() => { if (current) setWidgetError(true) })
    return () => { current = false }
  }, [pdf, pageNumber, fields, width, near])
  return <section ref={page} id={'sheet-page-' + pageNumber} className="sheet-page" aria-label={'Página ' + pageNumber}
    style={{ width, minHeight: height || width * 1.294 }}>
    {near && <Page pageNumber={pageNumber} width={width} renderAnnotationLayer={false} renderForms={fields.size > 0 && !widgetError} />}
    {near && widgets.map((item, index) => <Overlay key={item.field.name + ':' + index} item={item}
      value={Object.hasOwn(values, item.field.name) ? values[item.field.name] : undefined}
      edit={(value) => edit(item.field.name, value)} />)}
    {widgetError && <p role="status" className="form-feedback">No se pudieron mostrar los campos de esta página.</p>}
  </section>
}

