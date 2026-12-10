import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/TextLayer.css'
import type { PdfField, PdfValue, Sheet } from './models'
import { LoadingScreen } from '../../shared/components/LoadingScreen'
import { SheetCanvas, type WidgetAppearance } from './SheetCanvas'
import { SheetControl } from './SheetControl'
import { buttonChecked, hasNativeAppearance, widgetStyle, type PdfWidget, type SheetWidget } from './sheetWidgets'

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
export const pdfOptions = { isEvalSupported: false, enableXfa: false }
export type PdfDocument = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>
type PageProxy = Awaited<ReturnType<PdfDocument['getPage']>>

function getAppearance(item: SheetWidget, values: Sheet['values']): WidgetAppearance {
  const { field, annotation } = item
  const { id } = annotation
  if (!hasNativeAppearance(item)) return [id, { noView: true }]
  if (!Object.hasOwn(values, field.name)) return [id, null]
  const value = values[field.name]
  if (field.kind === 'checkbox' || field.kind === 'radio') {
    const checked = buttonChecked(item, value)
    const option = annotation.buttonValue ?? annotation.exportValue
    const originallyChecked = option !== undefined && annotation.fieldValue === option
    return [id, checked === originallyChecked ? null : { value: checked }]
  }
  return [id, typeof value === 'string' && value !== annotation.fieldValue ? { value } : null]
}

export function SheetPage({ pdf, pageNumber, width, height, fields, values, edit, target, allowNearby, onReady }: {
  pdf: PdfDocument; pageNumber: number; width: number; height: number; fields: Map<string, PdfField>; values: Sheet['values']
  edit(name: string, value: PdfValue): void; target: HTMLElement | null; allowNearby: boolean
  onReady?(page: number, width: number): void
}) {
  const page = useRef<HTMLElement>(null)
  const [near, setNear] = useState(pageNumber === 1)
  const shouldRender = !!onReady || (allowNearby && near)
  const [source, setSource] = useState<{ page: PageProxy; annotations: PdfWidget[]; widgetError: boolean }>()
  const [paintWidth, setPaintWidth] = useState<number>()
  const [textWidth, setTextWidth] = useState<number>()
  const [renderError, setRenderError] = useState(false)
  const rendered = renderError || (paintWidth === width && textWidth === width)
  const canvasRendered = useCallback(() => setPaintWidth(width), [width])
  const textRendered = useCallback(() => setTextWidth(width), [width])
  const renderFailed = useCallback(() => setRenderError(true), [])

  useEffect(() => {
    if (rendered) onReady?.(pageNumber, width)
  }, [rendered, onReady, pageNumber, width])

  useEffect(() => {
    if (!page.current || !target) return
    const observer = new IntersectionObserver(([entry]) => {
      setNear(entry.isIntersecting)
      if (!entry.isIntersecting && !onReady) {
        setPaintWidth(undefined)
        setTextWidth(undefined)
      }
    }, { root: target, rootMargin: '600px 0px' })
    observer.observe(page.current)
    return () => observer.disconnect()
  }, [target, onReady])

  useEffect(() => {
    if (!shouldRender || source) return
    let current = true
    void pdf.getPage(pageNumber).then(async (pageProxy) => {
      try {
        const annotations = await pageProxy.getAnnotations({ intent: 'display' }) as PdfWidget[]
        if (current) setSource({ page: pageProxy, annotations, widgetError: false })
      } catch {
        if (current) setSource({ page: pageProxy, annotations: [], widgetError: true })
      }
    }, () => { if (current) setRenderError(true) })
    return () => { current = false }
  }, [pdf, pageNumber, shouldRender, source])

  const widgets = useMemo(() => {
    if (!source) return []
    const scale = width / source.page.getViewport({ scale: 1 }).width
    const viewport = source.page.getViewport({ scale })
    return source.annotations.flatMap((annotation) => {
      const field = fields.get(annotation.fieldName)
      if (annotation.subtype !== 'Widget' || annotation.hidden || !field || !annotation.rect) return []
      const rect = viewport.convertToViewportRectangle(annotation.rect)
      return [{ annotation, field, style: widgetStyle(annotation, rect, scale, viewport.rotation, !!field.multiline) }]
    })
  }, [fields, source, width])

  // The key only changes when a value painted by PDF.js changes. Typing in a
  // field currently shown as HTML does not repaint the template.
  const appearances = JSON.stringify(widgets.map(item => getAppearance(item, values)))
  return <section ref={page} id={'sheet-page-' + pageNumber} className="sheet-page" aria-label={'Página ' + pageNumber}
    style={{ width, minHeight: height }}>
    {shouldRender && !rendered && !onReady && <div className="sheet-page-loading"><LoadingScreen label={'Cargando página ' + pageNumber + '.'} /></div>}
    {shouldRender && <div className={rendered ? undefined : 'sheet-render-pending'} inert={!rendered}>
      {renderError ? <p role="alert" className="form-feedback">No se pudo mostrar esta página del PDF.</p> : <>
        {source && <SheetCanvas pdf={pdf} page={source.page} width={width} appearances={appearances} onPaint={canvasRendered} onError={renderFailed} />}
        <div className="sheet-text-layer">
          <Page pageNumber={pageNumber} width={width} canvasBackground="transparent" renderMode="none" renderAnnotationLayer={false}
            loading={null} onLoadError={renderFailed} onRenderTextLayerSuccess={textRendered}
            onGetTextError={textRendered} onRenderTextLayerError={textRendered} />
        </div>
        {widgets.map(item => <SheetControl key={item.annotation.id} item={item}
          value={Object.hasOwn(values, item.field.name) ? values[item.field.name] : undefined}
          edit={value => edit(item.field.name, value)} />)}
      </>}
      {source?.widgetError && <p role="status" className="form-feedback">No se pudieron mostrar los campos de esta página.</p>}
    </div>}
  </section>
}
