import { lazy, Suspense, useCallback, useId, useRef, useState } from 'react'
import { FileUp, ImageUp, Plus, X } from 'lucide-react'
import { LoadingScreen } from '../../shared/components/LoadingScreen'
import { Popup } from '../../shared/components/Controls'
import { IconButton } from '../../shared/components/IconButton'
import { formImageTypes, useFormImageDrop } from '../../shared/components/useFormImageDrop'
import { messageOf } from '../../shared/services/api'
import type { Sheet } from '../character-sheet/models'
import { characterApi } from './api'
import type { Character } from './models'
import '../../shared/styles/form-options.css'

const NewCharacterSheet = lazy(() => import('../character-sheet/SheetViewer').then(module => ({ default: module.NewCharacterSheet })))

export function CharacterCreate({ changed }: { changed(character: Character): void }) {
  const [image, setImage] = useState<File>()
  const [pdf, setPdf] = useState<File>()
  const [edits, setEdits] = useState<Sheet['values']>()
  const [draftOpen, setDraftOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selectImage = useCallback((file: File) => {
    setImage(file)
    setError('')
  }, [])
  const { input: imageInput, draggingImage } = useFormImageDrop(selectImage, busy)
  const pdfInput = useRef<HTMLInputElement>(null)
  const draftDialog = useRef<HTMLDialogElement>(null)
  const confirmation = useRef<HTMLDialogElement>(null)
  const pending = useRef<FormData | null>(null)
  const confirmationTitle = useId()

  async function save(close: () => void) {
    const data = pending.current
    if (!data) return
    pending.current = null
    confirmation.current?.close()
    setBusy(true)
    try {
      const character = await characterApi.save(data)
      close()
      changed(character)
    } catch (failure) { setError(messageOf(failure)) }
    finally { setBusy(false) }
  }

  return <Popup title="Nuevo personaje" className="form-options-popup" anchor={open =>
    <button className="button primary" onClick={() => {
      setImage(undefined)
      if (imageInput.current) imageInput.current.value = ''
      setPdf(undefined)
      setEdits(undefined)
      setError('')
      open()
    }}>Nuevo personaje</button>}>
    {close => <>
      <form onSubmit={event => {
        event.preventDefault()
        if (busy) return
        if (!image || (!pdf && !edits)) {
          setError('Cargá una imagen y elegí cargar un PDF o crear una ficha.')
          return
        }
        const data = new FormData()
        data.set('image', image)
        if (pdf) data.set('pdf', pdf)
        else data.set('templateEdits', JSON.stringify(edits))
        pending.current = data
        setError('')
        confirmation.current?.showModal()
      }}>
        <input ref={imageInput} type="file" accept={formImageTypes} hidden aria-label="Archivo de imagen"
          onChange={event => {
            const selected = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (selected) selectImage(selected)
          }} />
        <input ref={pdfInput} type="file" accept=".pdf,application/pdf" hidden aria-label="Archivo de ficha PDF"
          onChange={event => {
            const selected = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (selected) { setPdf(selected); setEdits(undefined); setError('') }
          }} />
        <div className="form-options">
          <button type="button" className="button" disabled={busy} data-selected={!!image} data-dragging={draggingImage} onClick={() => imageInput.current?.click()}>
            <ImageUp aria-hidden="true" /><span>Cargar imagen</span>
            {image ? <small title={image.name}>{image.name}</small> : <small>o arrastrá una imagen</small>}
          </button>
          <button type="button" className="button" disabled={busy} data-selected={!!pdf} onClick={() => pdfInput.current?.click()}>
            <FileUp aria-hidden="true" /><span>Cargar ficha</span>
            {pdf && <small title={pdf.name}>{pdf.name}</small>}
          </button>
          <button type="button" className="button" disabled={busy} data-selected={!!edits} onClick={() => {
            setDraftOpen(true)
            draftDialog.current?.showModal()
          }}>
            <Plus aria-hidden="true" /><span>Crear ficha</span>
            {edits && <small>Ficha preparada</small>}
          </button>
        </div>
        {error && <p role="alert" className="form-feedback">{error}</p>}
        <div className="popup-actions">
          <button type="button" className="button" onClick={close} disabled={busy}>Cancelar</button>
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
      <dialog ref={draftDialog} className="sheet-dialog" aria-label="Crear ficha" onClose={() => setDraftOpen(false)}>
        {draftOpen && <Suspense fallback={<div className="sheet-opening">
          <LoadingScreen label="Cargando ficha." />
          <IconButton icon={X} label="Cerrar ficha" onClick={() => draftDialog.current?.close()} />
        </div>}>
          <NewCharacterSheet initialEdits={edits ?? {}} onClose={() => draftDialog.current?.close()} onUse={next => {
            setEdits(next)
            setPdf(undefined)
            setError('')
            draftDialog.current?.close()
          }} />
        </Suspense>}
      </dialog>
      <dialog ref={confirmation} className="popup character-create-confirmation" aria-labelledby={confirmationTitle}
        aria-describedby={confirmationTitle + '-message'}
        onCancel={event => event.preventDefault()}>
        <div className="popup-content">
          <header><h2 id={confirmationTitle}>Aviso</h2></header>
          <p id={confirmationTitle + '-message'}>Ten en cuenta que todo personaje que crees va a morir algún día. ¿Continuar?</p>
          <div className="popup-actions">
            <button type="button" className="button primary" onClick={() => void save(close)}>Continuar</button>
          </div>
        </div>
      </dialog>
    </>}
  </Popup>
}
