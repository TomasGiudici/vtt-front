import { useState } from 'react'
import { Popup } from '../../shared/components/Controls'
import { messageOf } from '../../shared/services/api'
import type { SavedEncounter } from './models'
import type { SavedMap } from '../maps/models'

export function Encounters({ maps, encounters, create, open, remove, importLocal }: {
  maps: SavedMap[]; encounters: SavedEncounter[]; create(name: string, map?: SavedMap): Promise<void>;
  open(id: string): Promise<void>; remove(id: string): Promise<void>; importLocal(): Promise<void>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function act(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() }
    catch (failure) { setError(messageOf(failure)) }
    finally { setBusy(false) }
  }
  return <section className="cloud-section">
    <div className="cloud-section-title">
      <h1>Combates</h1>
      <div className="cloud-actions">
        <button className="button" disabled={busy} onClick={() => void act(importLocal)}>Importar tablero local</button>
        <Popup title="Nuevo combate" anchor={(show) => <button className="button primary" disabled={busy} onClick={() => { setError(''); show() }}>Nuevo combate</button>}>
          {() => <form onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            void act(() => create(String(fields.get('name')), maps.find(({ id }) => id === fields.get('map'))))
          }}>
            <label className="field"><span>Nombre</span><input name="name" maxLength={100} required /></label>
            <label className="field"><span>Mapa</span><select name="map">
              <option value="">Tablero vacío</option>
              {maps.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            {error && <p role="alert" className="form-feedback">{error}</p>}
            <div className="popup-actions"><button className="button primary" disabled={busy}>Crear</button></div>
          </form>}
        </Popup>
      </div>
    </div>
    {error && <p role="alert" className="form-feedback">{error}</p>}
    {!encounters.length && <p className="muted">Todavía no guardaste combates.</p>}
    <div className="cloud-rows">{encounters.map((encounter) => <article className="cloud-card cloud-row" key={encounter.id}>
      <h2>{encounter.name}</h2>
      <button className="button primary" disabled={busy} onClick={() => void act(() => open(encounter.id))}>Abrir</button>
      <button className="button danger" disabled={busy} onClick={() => {
        if (window.confirm('¿Eliminar el combate «' + encounter.name + '»?')) void act(() => remove(encounter.id))
      }}>Eliminar</button>
    </article>)}</div>
  </section>
}
