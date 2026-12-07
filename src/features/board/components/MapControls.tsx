import { useState } from 'react'
import { ImageUp, Settings2 } from 'lucide-react'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage } from '../persistence/images'
import { MapDimensionFields, readMapDimensions } from '../../maps/MapDimensionFields'
import type { MapDimensions } from '../../maps/models'
import { defaultFeetPerPixel } from '../domain/scale'
import { NumberField, Popup } from '../../../shared/components/Controls'

export function MapControls({ report, uploadMap }: { report(message: string): void; uploadMap?(image: File, name: string, dimensions: MapDimensions): Promise<void> }) {
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [scaleError, setScaleError] = useState('')
  const { combat, change, ready, setTool } = useCombat()
  const { feetPerPixel } = combat

  return <div className="header-controls">
    <Popup title="Cargar mapa" anchor={(open) => <button className="button upload-button" disabled={!ready} onClick={() => { setUploadError(''); open() }} type="button">
      <ImageUp size={16} aria-hidden="true" /><span>Cargar mapa</span>
    </button>}>
      {(close) => <form onSubmit={async (event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const name = String(data.get('name')).trim()
        const image = data.get('image')
        if (!name || !(image instanceof File) || !image.size) return
        setUploadError('')
        setUploading(true)
        try {
          const dimensions = readMapDimensions(data)
          if (uploadMap) await uploadMap(image, name, dimensions)
          else {
            await inspectImage(image)
            change({
              name, feetPerPixel: defaultFeetPerPixel,
              map: { asset: registerImage(image), width: dimensions.widthFeet / defaultFeetPerPixel, height: dimensions.heightFeet / defaultFeetPerPixel },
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
        <label className="field"><span>Nombre</span><input name="name" maxLength={100} required /></label>
        <label className="field"><span>Imagen del mapa</span><input name="image" type="file" accept="image/*" required /></label>
        <MapDimensionFields />
        {uploadError && <p role="alert" className="form-feedback">{uploadError}</p>}
        <div className="popup-actions"><button className="button primary" disabled={uploading}>Cargar mapa</button></div>
      </form>}
    </Popup>
    <Popup title="Configurar escala" anchor={(open) => <button className="button" type="button" disabled={!ready} onClick={() => { setScaleError(''); open() }}>
      <Settings2 size={16} aria-hidden="true" /><span>Escala</span>
    </button>}>
      {(close) => <>
        <NumberField label="Pies por píxel del mapa" value={feetPerPixel} decimal onChange={(scale) => {
          if (scale <= 0 || !Number.isFinite(1000 / scale)) {
            setScaleError('Ingresá una escala válida mayor que cero.')
            return false
          }
          setScaleError('')
          change({ feetPerPixel: scale })
        }} />
        {scaleError && <p role="alert" className="form-feedback">{scaleError}</p>}
        <button className="button calibration-trigger" type="button" disabled={!combat.map} onClick={() => { close(); setTool('calibrate') }}>
          Calibrar con dos puntos
        </button>
        {uploadMap && <>
          <label className="check-row">
            <input type="checkbox" checked={combat.grid?.visible ?? false}
              onChange={(event) => change({ grid: { sizePx: combat.grid?.sizePx ?? 64, visible: event.target.checked } })} />
            Cuadrícula visual
          </label>
          {combat.grid?.visible && <NumberField label="Separación de líneas (px)" value={combat.grid.sizePx} min={8} max={600}
            onChange={(sizePx) => change({ grid: { visible: true, sizePx } })} />}
        </>}
        <div className="popup-actions"><button className="button primary" type="button" onClick={close}>Listo</button></div>
      </>}
    </Popup>
  </div>
}
