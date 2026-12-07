import { useState } from 'react'
import { Popup } from '../../shared/components/Controls'
import { useImage } from '../../shared/services/useImage'
import { messageOf } from '../../shared/services/api'
import { MapDimensionFields, readMapDimensions } from './MapDimensionFields'
import { mapDimensions, type SavedMap } from './models'
import { mapApi, uploadMap } from './api'

function MapCard({ map, changed, remove, useMap }: {
  map: SavedMap; changed(value: SavedMap): void; remove(id: string): Promise<void>; useMap?(value: SavedMap): void
}) {
  const image = useImage({ source: 'remote', id: map.imageId })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <article className="cloud-card scene-card">
    {image && <img src={image.src} alt="" />}
    <h2>{map.name}</h2>
    <p className="muted">{(map.width * map.feetPerPixel).toLocaleString('es-AR')} × {(map.height * map.feetPerPixel).toLocaleString('es-AR')} pies</p>
    <div className="cloud-actions">
      {useMap && <button className="button primary" onClick={() => useMap(map)}>Usar en el combate</button>}
      <Popup title="Editar mapa" anchor={(open) => <button className="button" onClick={() => { setError(''); open() }}>Editar</button>}>
        {(close) => <form onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const file = data.get('image')
          setBusy(true)
          setError('')
          try {
            const dimensions = readMapDimensions(data)
            if (file instanceof File && file.size) {
              const upload = new FormData()
              upload.set('image', file)
              changed(await mapApi.replaceImage(map.id, upload))
            }
            changed(await mapApi.change(map.id, { name: String(data.get('name')), dimensions }))
            close()
          } catch (failure) { setError(messageOf(failure)) }
          finally { setBusy(false) }
        }}>
          <label className="field"><span>Nombre</span><input name="name" defaultValue={map.name} maxLength={100} required /></label>
          <MapDimensionFields dimensions={mapDimensions(map, map.feetPerPixel)} />
          <label className="field"><span>Reemplazar imagen</span><input type="file" name="image" accept="image/*" /></label>
          {error && <p role="alert" className="form-feedback">{error}</p>}
          <div className="popup-actions"><button className="button primary" disabled={busy}>Guardar</button></div>
        </form>}
      </Popup>
      <button className="button danger" disabled={busy} onClick={async () => {
        if (!window.confirm('¿Eliminar «' + map.name + '» y todos los combates que usan este mapa?')) return
        setBusy(true)
        setError('')
        try { await remove(map.id) }
        catch (failure) { setError(messageOf(failure)) }
        finally { setBusy(false) }
      }}>Eliminar</button>
    </div>
    {error && <p role="status" className="form-feedback">{error}</p>}
  </article>
}

export function Maps({ maps, changed, remove, useMap }: {
  maps: SavedMap[]; changed(value: SavedMap): void; remove(id: string): Promise<void>; useMap?(value: SavedMap): void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <section className="cloud-section">
    <div className="cloud-section-title">
      <h1>Mapas</h1>
      <Popup title="Nuevo mapa" anchor={(open) => <button className="button primary" onClick={() => { setError(''); open() }}>Nuevo mapa</button>}>
        {(close) => <form onSubmit={async (event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          setBusy(true)
          setError('')
          try {
            changed(await uploadMap(data.get('image') as File, String(data.get('name')), { dimensions: readMapDimensions(data) }))
            close()
          } catch (failure) { setError(messageOf(failure)) }
          finally { setBusy(false) }
        }}>
          <label className="field"><span>Nombre</span><input name="name" maxLength={100} required /></label>
          <label className="field"><span>Imagen del mapa</span><input name="image" type="file" accept="image/*" required /></label>
          <MapDimensionFields />
          {error && <p role="alert" className="form-feedback">{error}</p>}
          <div className="popup-actions"><button className="button primary" disabled={busy}>Guardar</button></div>
        </form>}
      </Popup>
    </div>
    {!maps.length && <p className="muted">Todavía no guardaste mapas.</p>}
    <div className="cloud-cards">{maps.map((map) => <MapCard key={map.id} map={map} changed={changed} remove={remove} useMap={useMap} />)}</div>
  </section>
}

