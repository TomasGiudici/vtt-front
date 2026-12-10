import { useState } from 'react'
import type { ReactNode } from 'react'
import { ImageUp } from 'lucide-react'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage } from '../persistence/images'
import { MapCreateFields, readMapDraft } from '../../maps/MapCreateFields'
import type { MapDimensions } from '../../maps/models'
import { defaultFeetPerPixel } from '../domain/scale'
import { IconButton } from '../../../shared/components/IconButton'
import { NumberField, Popup } from '../../../shared/components/Controls'

export function MapControls({ report, uploadMap, savedMapPicker }: { report(message: string): void; savedMapPicker?: ReactNode; uploadMap?(image: File | undefined, name: string, dimensions: MapDimensions): Promise<void> }) {
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [draft, setDraft] = useState(0)
  const { combat, change, ready, dragging } = useCombat()

  return <>
    <Popup title="Cargar mapa" className="form-options-popup" anchor={(open) => <IconButton icon={ImageUp} label="Cargar mapa"
      disabled={!ready || dragging || uploading} onClick={() => { setUploadError(''); setDraft(current => current + 1); open() }} />
    }>
      {(close) => <>
        {savedMapPicker}
        {uploadMap && <>
          <label className="check-row">
            <input type="checkbox" checked={combat.grid?.visible ?? false}
              onChange={(event) => change({ grid: { sizePx: combat.grid?.sizePx ?? 64, visible: event.target.checked } })} />
            Cuadrícula visual
          </label>
          {combat.grid?.visible && <NumberField label="Separación de líneas (px)" value={combat.grid.sizePx} min={8} max={600}
            onChange={(sizePx) => change({ grid: { visible: true, sizePx } })} />}
        </>}
        <form key={draft} onSubmit={async (event) => {
            event.preventDefault()
            if (uploading) return
            const data = new FormData(event.currentTarget)
            setUploadError('')
            setUploading(true)
            try {
              const { image, name, dimensions } = readMapDraft(data)
              if (uploadMap) await uploadMap(image, name, dimensions)
              else {
                if (image) await inspectImage(image)
                change({
                  name, feetPerPixel: defaultFeetPerPixel,
                  map: { asset: image ? registerImage(image) : undefined, width: dimensions.widthFeet / defaultFeetPerPixel, height: dimensions.heightFeet / defaultFeetPerPixel },
                })
              }
              close()
              report('Mapa cargado.')
            } catch (error) {
              setUploadError(error instanceof Error ? error.message : 'No se pudo cargar el mapa.')
            } finally {
              setUploading(false)
            }
          }}>
            <MapCreateFields disabled={uploading} />
            {uploadError && <p role="alert" className="form-feedback">{uploadError}</p>}
            <div className="popup-actions"><button className="button primary" disabled={uploading}>Cargar mapa</button></div>
        </form>
      </>}
    </Popup>
  </>
}
