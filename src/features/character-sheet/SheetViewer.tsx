import { privateFile } from '../../shared/services/privateFiles'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Document } from 'react-pdf'
import { Lightbulb, X } from 'lucide-react'
import { pdfOptions, SheetPage } from './SheetPage'
import type { PdfDocument } from './SheetPage'
import { messageOf } from '../../shared/services/api'
import type { Character } from '../characters/models'
import type { PdfValue, Sheet } from './models'
import { sheetApi, type loadSheet } from './api'
import { useSheetDraft } from './sheetDraft'
import { LoadingScreen } from '../../shared/components/LoadingScreen'
import { IconButton } from '../../shared/components/IconButton'
import './sheet.css'

function SheetOpening({ error, onClose }: { error?: string; onClose(): void }) {
  return <div className="sheet-opening">
    {error ? <p role="alert" className="sheet-message">{error}</p> : <LoadingScreen label="Cargando ficha." />}
    <IconButton icon={X} label="Cerrar ficha" onClick={onClose} />
  </div>
}

type SheetDraft = Pick<ReturnType<typeof useSheetDraft>, 'values' | 'edit'> &
  Partial<Pick<ReturnType<typeof useSheetDraft>, 'status' | 'error' | 'flush'>>

function OpenSheet({ blob, sheet, draft, onClose, saved, onUse }: {
  blob: Blob; sheet: Pick<Sheet, 'fields'>; draft: SheetDraft; onClose(): void; onUse?(): void
  saved?: { character: Character; onSaved(): void; onReplace(sheet: Sheet): void; characterActions?: ReactNode }
}) {
  const [pdf, setPdf] = useState<PdfDocument>()
  const [light, setLight] = useState(false)
  const filterId = useId()
  const [zoom, setZoom] = useState(1)
  const [stage, setStage] = useState<HTMLDivElement | null>(null)
  const [viewport, setViewport] = useState<{ width: number; height: number }>()
  const [pageRatios, setPageRatios] = useState(() => new Map<number, number>())
  const [renderedPages, setRenderedPages] = useState(new Map<number, number>())
  const [ready, setReady] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const fields = useMemo(() => new Map(sheet.fields.map((field) => [field.name, field])), [sheet.fields])

  useEffect(() => {
    if (!stage) return
    const observer = new ResizeObserver(([{ contentRect }]) => setViewport({
      width: Math.max(220, contentRect.width - 26), height: contentRect.height,
    }))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [stage])

  useEffect(() => {
    if (!pdf) return
    let active = true
    const setRatio = (page: number, ratio: number) => {
      if (active) setPageRatios(previous => new Map(previous).set(page, ratio))
    }
    for (let page = 1; page <= pdf.numPages; page++) {
      void pdf.getPage(page).then(source => {
        const size = source.getViewport({ scale: 1 })
        setRatio(page, size.height / size.width)
      }).catch(() => setRatio(page, 1.294))
    }
    return () => { active = false }
  }, [pdf])

  const width = viewport ? Math.round(viewport.width * zoom) : 0
  let firstVisiblePages = 0
  let visiblePagesReady = false
  if (!ready && pdf && viewport) {
    let top = 0
    visiblePagesReady = true
    for (let page = 1; page <= pdf.numPages; page++) {
      firstVisiblePages = page
      const ratio = pageRatios.get(page)
      if (renderedPages.get(page) !== width) visiblePagesReady = false
      if (ratio === undefined) {
        visiblePagesReady = false
        break
      }
      top += width * ratio + 12
      if (top >= viewport.height) break
    }
  }
  const markRendered = useCallback((number: number, renderedWidth: number) => {
    setRenderedPages(previous => previous.get(number) === renderedWidth ? previous : new Map(previous).set(number, renderedWidth))
  }, [])
  useEffect(() => {
    if (visiblePagesReady) setReady(true)
  }, [visiblePagesReady])

  async function act(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { if (!draft.flush || await draft.flush()) await action() }
    catch (failure) { setError(messageOf(failure)) }
    finally { setBusy(false) }
  }

  return <>
    {!ready && <SheetOpening error={pdfError} onClose={onClose} />}
    <section className={'sheet-viewer ' + (light ? 'sheet-light' : 'sheet-dark') + (ready ? '' : ' sheet-render-pending')}
      style={{ '--sheet-dark-filter': 'url(#' + filterId + ')' } as CSSProperties} inert={!ready}>
    <svg className="sheet-filters" width="0" height="0" aria-hidden="true">
      <filter id={filterId} colorInterpolationFilters="sRGB">
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncR type="table" tableValues=".847 .125" />
          <feFuncG type="table" tableValues=".835 .125" />
          <feFuncB type="table" tableValues=".8 .122" />
        </feComponentTransfer>
      </filter>
    </svg>
    <header className="sheet-toolbar">
      <IconButton icon={X} label="Cerrar ficha" disabled={busy} onClick={() => void act(async () => onClose())} />
      {draft.status && <span role="status">{({ saved: 'Guardado', saving: 'Guardando…', pending: 'Cambios pendientes', error: 'Error de guardado' })[draft.status]}</span>}
      <button className="button" aria-label="Alejar ficha" onClick={() => setZoom((value) => Math.max(0.5, value / 1.2))}>−</button>
      <button className="button" aria-label="Acercar ficha" onClick={() => setZoom((value) => Math.min(3, value * 1.2))}>+</button>
      <IconButton icon={Lightbulb} label="Apariencia original" pressed={light} onClick={() => setLight(value => !value)} />
      {onUse && <button className="button primary" onClick={onUse}>Usar ficha</button>}
      {saved && <>
      <button className="button" disabled={busy} onClick={() => file.current?.click()}>Reemplazar PDF</button>
      <button className="button primary" disabled={busy} onClick={() => void act(async () => {
        const updated = await sheetApi.export(saved.character.id)
        const url = URL.createObjectURL(updated)
        const link = document.createElement('a')
        link.href = url
        link.download = saved.character.name + '.pdf'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      })}>Descargar PDF</button>
      {saved.characterActions}
      <input ref={file} type="file" accept=".pdf,application/pdf" hidden onChange={(event) => {
        const original = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!original || !window.confirm('¿Reemplazar el PDF y los valores guardados de esta ficha?')) return
        void act(async () => {
          const form = new FormData()
          form.set('pdf', original)
          saved.onReplace(await sheetApi.replace(saved.character.id, form))
          saved.onSaved()
        })
      }} />
      </>}
    </header>
    {(error || draft.error) && <div role="alert" className="sheet-message">
      {error || draft.error} {draft.error && <>
        <button className="button" onClick={() => void draft.flush?.()}>Reintentar guardado</button>
        <button className="button danger" onClick={() => {
          if (window.confirm('¿Cerrar la ficha y descartar los cambios pendientes?')) onClose()
        }}>Cerrar y descartar</button>
      </>}
    </div>}
    {!fields.size && <p className="sheet-message">El PDF está disponible en modo lectura. No se detectaron campos AcroForm compatibles.</p>}
    <div className="sheet-scroll" ref={setStage}>
      <Document file={blob} options={pdfOptions} onLoadSuccess={setPdf} loading={null}
        onLoadError={() => setPdfError('No se pudo interpretar este PDF.')}
        onSourceError={() => setPdfError('No se pudo abrir este PDF.')}>
        {pdf && viewport && Array.from({ length: pdf.numPages }, (_, index) => <SheetPage key={index} pdf={pdf} pageNumber={index + 1}
          width={width} height={width * (pageRatios.get(index + 1) ?? pageRatios.get(1) ?? 1.294)}
          fields={fields} values={draft.values} edit={draft.edit} target={stage} allowNearby={ready}
          onReady={index < firstVisiblePages ? markRendered : undefined} />)}
      </Document>
    </div>
    </section>
  </>
}

function SavedSheet({ character, blob, sheet, onClose, onSaved, onReplace, characterActions }: {
  character: Character; blob: Blob; sheet: Sheet; onClose(): void; onSaved(): void; onReplace(sheet: Sheet): void; characterActions?: ReactNode
}) {
  const draft = useSheetDraft(character.id, sheet, onSaved)
  return <OpenSheet blob={blob} sheet={sheet} draft={draft} onClose={onClose}
    saved={{ character, onSaved, onReplace, characterActions }} />
}

export function NewCharacterSheet({ initialEdits, onClose, onUse }: {
  initialEdits: Sheet['values']; onClose(): void; onUse(edits: Sheet['values']): void
}) {
  const [content, setContent] = useState<{ sheet: Pick<Sheet, 'fields' | 'values'>; blob: Blob }>()
  const [edits, setEdits] = useState(initialEdits)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void Promise.all([sheetApi.template(), sheetApi.templatePdf()]).then(([sheet, blob]) => {
      if (alive) setContent({ sheet, blob })
    }).catch(failure => { if (alive) setError(messageOf(failure)) })
    return () => { alive = false }
  }, [])
  if (!content) return <SheetOpening error={error} onClose={onClose} />
  const draft = {
    values: { ...content.sheet.values, ...edits },
    edit: (name: string, value: PdfValue) => setEdits(previous => ({ ...previous, [name]: value })),
  }
  return <OpenSheet {...content} draft={draft} onClose={onClose} onUse={() => onUse(edits)} />
}

export function SheetViewer({ character, content, onClose, onSaved, characterActions }: {
  character: Character; content: ReturnType<typeof loadSheet>; onClose(): void; onSaved(): void; characterActions?: ReactNode
}) {
  const [sheet, setSheet] = useState<Sheet>()
  const [file, setFile] = useState<{ id: string; blob: Blob }>()
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void content.then(({ sheet, blob }) => {
      if (!alive) return
      setSheet(sheet)
      setFile({ id: sheet.pdfId, blob })
    }).catch((failure) => { if (alive) setError(messageOf(failure)) })
    return () => { alive = false }
  }, [content])
  useEffect(() => {
    let alive = true
    if (sheet && file?.id !== sheet.pdfId) void privateFile(sheet.pdfId).then((blob) => { if (alive) setFile({ id: sheet.pdfId, blob }) })
      .catch((failure) => { if (alive) setError(messageOf(failure)) })
    return () => { alive = false }
  }, [sheet, file?.id])
  if ((!sheet || file?.id !== sheet.pdfId) && error) return <section className="sheet-viewer sheet-message">
    <header className="sheet-toolbar">
      <IconButton icon={X} label="Cerrar ficha" onClick={onClose} />
      {characterActions}
    </header>
    <p role="alert">{error}</p>
  </section>
  if (!sheet || file?.id !== sheet.pdfId) return <SheetOpening onClose={onClose} />
  return <SavedSheet key={sheet.pdfId} sheet={sheet} blob={file.blob} character={character}
    onClose={onClose} onSaved={onSaved} characterActions={characterActions} onReplace={(next) => { setError(''); setSheet(next) }} />
}
