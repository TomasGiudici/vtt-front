import { useEffect, useRef } from 'react'
import { pdfjs } from 'react-pdf'
import type { PdfDocument } from './SheetPage'

type PageProxy = Awaited<ReturnType<PdfDocument['getPage']>>
export type WidgetAppearance = [id: string, override: { noView?: true; value?: string | boolean } | null]

export function SheetCanvas({ pdf, page, width, appearances, onPaint, onError }: {
  pdf: PdfDocument
  page: PageProxy
  width: number
  appearances: string
  onPaint(): void
  onError(): void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const output = canvas.current
    if (!output) return
    for (const [id, override] of JSON.parse(appearances) as WidgetAppearance[]) {
      pdf.annotationStorage.remove(id)
      if (override) pdf.annotationStorage.setValue(id, override)
    }

    const scale = width / page.getViewport({ scale: 1 }).width
    const density = Math.min(window.devicePixelRatio || 1, 2)
    const viewport = page.getViewport({ scale: scale * density })
    const buffer = document.createElement('canvas')
    buffer.width = Math.ceil(viewport.width)
    buffer.height = Math.ceil(viewport.height)
    const context = buffer.getContext('2d', { alpha: false })
    if (!context) { onError(); return }

    // PDF.js paints the template and the original AcroForm appearances together.
    const render = page.render({
      canvas: buffer, canvasContext: context, viewport, annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE,
    })
    let active = true
    void render.promise.then(() => {
      if (!active) return
      const target = output.getContext('2d', { alpha: false })
      if (!target) { onError(); return }
      output.width = buffer.width
      output.height = buffer.height
      target.drawImage(buffer, 0, 0)
      onPaint()
    }).catch(() => { if (active) onError() }).finally(() => { buffer.width = 0; buffer.height = 0 })
    return () => { active = false; render.cancel() }
  }, [appearances, onError, onPaint, page, pdf, width])

  return <canvas ref={canvas} className="sheet-canvas" aria-hidden="true" />
}
