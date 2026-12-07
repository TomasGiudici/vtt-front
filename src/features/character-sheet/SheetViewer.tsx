import { privateFile } from '../../shared/services/privateFiles'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Document } from 'react-pdf'
import { pdfOptions, SheetPage } from './SheetPage'
import type { PdfDocument } from './SheetPage'
import { messageOf } from '../../shared/services/api'
import type { Character } from '../characters/models'
import type { Sheet } from './models'
import { sheetApi } from './api'
import { useSheetDraft } from './sheetDraft'

function OpenSheet({ character, blob, sheet, onClose, onSaved, onReplace }: {
  character: Character; blob: Blob; sheet: Sheet; onClose(): void; onSaved(): void; onReplace(sheet: Sheet): void
}) {
  const [pdf, setPdf] = useState<PdfDocument>()
  const [page, setPage] = useState(1)
  const [light, setLight] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [stage, setStage] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(650)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const viewer = useRef<HTMLElement>(null)
  const fields = useMemo(() => new Map(sheet.fields.map((field) => [field.name, field])), [sheet.fields])
  const draft = useSheetDraft(character.id, sheet, onSaved)

  useEffect(() => {
    if (!stage) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, entry.contentRect.width - 26)))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [stage])

  const navigate = (next: number) => stage?.querySelector('#sheet-page-' + next)?.scrollIntoView({ block: 'start' })
  async function act(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { if (await draft.flush()) await action() }
    catch (failure) { setError(messageOf(failure)) }
    finally { setBusy(false) }
  }

  return <section ref={viewer} className={'sheet-viewer ' + (light ? 'sheet-light' : 'sheet-dark')}>
    <header className="sheet-toolbar">
      <button className="button" disabled={busy} onClick={() => void act(async () => onClose())}>Cerrar ficha</button>
      <h2>{character.name}</h2>
      <span role="status">{({ saved: 'Guardado', saving: 'Guardando…', pending: 'Cambios pendientes', error: 'Error de guardado' })[draft.status]}</span>
      <button className="button" disabled={page <= 1} onClick={() => navigate(page - 1)} aria-label="Página anterior">‹</button>
      <span>{page} / {pdf?.numPages ?? '–'}</span>
      <button className="button" disabled={!pdf || page >= pdf.numPages} onClick={() => navigate(page + 1)} aria-label="Página siguiente">›</button>
      <button className="button" aria-label="Alejar ficha" onClick={() => setZoom((value) => Math.max(0.5, value / 1.2))}>−</button>
      <button className="button" aria-label="Acercar ficha" onClick={() => setZoom((value) => Math.min(3, value * 1.2))}>+</button>
      <button className="button" onClick={() => setZoom(1)}>Ajustar ancho</button>
      <button className="button" onClick={() => setLight(!light)}>{light ? 'Modo oscuro' : 'Apariencia original'}</button>
      <button className="button" onClick={() => {
        const operation = document.fullscreenElement ? document.exitFullscreen() : viewer.current?.requestFullscreen()
        void operation?.catch(() => setError('El navegador no permitió abrir pantalla completa.'))
      }}>Pantalla completa</button>
      <button className="button" disabled={busy} onClick={() => file.current?.click()}>Reemplazar PDF</button>
      <button className="button primary" disabled={busy} onClick={() => void act(async () => {
        const updated = await sheetApi.export(character.id)
        const url = URL.createObjectURL(updated)
        const link = document.createElement('a')
        link.href = url
        link.download = character.name + '.pdf'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      })}>Descargar PDF</button>
      <input ref={file} type="file" accept=".pdf,application/pdf" hidden onChange={(event) => {
        const original = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!original || !window.confirm('¿Reemplazar el PDF y los valores guardados de esta ficha?')) return
        void act(async () => {
          const form = new FormData()
          form.set('pdf', original)
          onReplace(await sheetApi.replace(character.id, form))
          onSaved()
        })
      }} />
    </header>
    {(error || draft.error) && <div role="alert" className="sheet-message">
      {error || draft.error} {draft.error && <>
        <button className="button" onClick={() => void draft.flush()}>Reintentar guardado</button>
        <button className="button danger" onClick={() => {
          if (window.confirm('¿Cerrar la ficha y descartar los cambios pendientes?')) onClose()
        }}>Cerrar y descartar</button>
      </>}
    </div>}
    {!fields.size && <p className="sheet-message">El PDF está disponible en modo lectura. No se detectaron campos AcroForm compatibles.</p>}
    <div className="sheet-scroll" ref={setStage}>
      <Document file={blob} options={pdfOptions} onLoadSuccess={setPdf} onLoadError={() => setError('No se pudo interpretar este PDF.')}
        loading={<p className="sheet-message">Abriendo PDF…</p>}>
        {pdf && Array.from({ length: pdf.numPages }, (_, index) => <SheetPage key={index} pdf={pdf} pageNumber={index + 1}
          width={Math.round(width * zoom)} fields={fields} values={draft.values} edit={draft.edit} target={stage} activate={setPage} />)}
      </Document>
    </div>
  </section>
}

export function SheetViewer({ character, onClose, onSaved }: { character: Character; onClose(): void; onSaved(): void }) {
  const [sheet, setSheet] = useState<Sheet>()
  const [file, setFile] = useState<{ id: string; blob: Blob }>()
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void sheetApi.get(character.id).then((result) => { if (alive) setSheet(result) })
      .catch((failure) => { if (alive) setError(messageOf(failure)) })
    return () => { alive = false }
  }, [character.id])
  useEffect(() => {
    let alive = true
    if (sheet) void privateFile(sheet.pdfId).then((blob) => { if (alive) setFile({ id: sheet.pdfId, blob }) })
      .catch((failure) => { if (alive) setError(messageOf(failure)) })
    return () => { alive = false }
  }, [sheet])
  if (!sheet || file?.id !== sheet.pdfId) return <section className="sheet-viewer sheet-message">
    <button className="button" onClick={onClose}>Cerrar ficha</button>
    <p role="status">{error || 'Cargando ficha…'}</p>
  </section>
  return <OpenSheet key={sheet.pdfId} sheet={sheet} blob={file.blob} character={character}
    onClose={onClose} onSaved={onSaved} onReplace={(next) => { setError(''); setSheet(next) }} />
}
