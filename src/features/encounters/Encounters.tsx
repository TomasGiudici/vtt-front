import { useEffect, useRef, useState } from 'react'
import { Check, Map as MapIcon, Plus } from 'lucide-react'
import './participants.css'
import { encounterApi } from './api'
import { LoadingIndicator } from '../../shared/components/LoadingIndicator'
import { LoadingScreen } from '../../shared/components/LoadingScreen'
import { Popup } from '../../shared/components/Controls'
import { messageOf } from '../../shared/services/api'
import type { SavedEncounter } from './models'
import { MapCreateFields, readMapDraft } from '../maps/MapCreateFields'
import type { MapDimensions, SavedMap } from '../maps/models'

export function Encounters({ currentUser, maps, encounters, create, saveMap, open, remove, importLocal }: {
  currentUser: string; maps: SavedMap[]; encounters: SavedEncounter[]; create(name: string, map?: SavedMap, playerIds?: string[]): Promise<void>;
  open(id: string): Promise<void>; remove(id: string): Promise<void>; importLocal(): Promise<void>
  saveMap(image: File | undefined, name: string, dimensions: MapDimensions): Promise<SavedMap>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string>()
  const [users, setUsers] = useState<{ id: string; email: string }[]>()
  const [usersError, setUsersError] = useState('')
  const [mapMode, setMapMode] = useState<'saved' | 'new'>()
  const [mapId, setMapId] = useState('')
  const selectedMap = maps.find(({ id }) => id === mapId)
  const usersRequest = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => usersRequest.current?.abort(), [])

  async function loadUsers() {
    usersRequest.current?.abort()
    const request = new AbortController()
    usersRequest.current = request
    setUsers(undefined)
    setUsersError('')
    try {
      const available = await encounterApi.users(request.signal)
      if (!request.signal.aborted) setUsers(available.filter(({ id }) => id !== currentUser))
    } catch (failure) {
      if (!request.signal.aborted) setUsersError(messageOf(failure))
    }
  }

  function showCreation(show: () => void) {
    setError('')
    setMapMode(undefined)
    setMapId('')
    void loadUsers()
    show()
  }
  async function act(key: string, action: () => Promise<void>) {
    setBusy(key)
    setError('')
    try { await action() }
    catch (failure) { setError(messageOf(failure)) }
    finally { setBusy(undefined) }
  }
  return <section className="cloud-section">
    <div className="cloud-section-title">
      <h1>Combates</h1>
      <div className="cloud-actions">
        <button className="button" disabled={!!busy} onClick={() => void act('import', importLocal)}>{busy === 'import' ? <LoadingIndicator label="Importando combate…" /> : 'Importar tablero local'}</button>
        <Popup title="Nuevo combate" className="form-options-popup" anchor={(show) => <button className="button primary" disabled={!!busy} onClick={() => showCreation(show)}>Nuevo combate</button>}>
          {() => usersError ? <div className="form-feedback">
            <p role="alert">{usersError}</p>
            <button className="button" onClick={() => void loadUsers()}>Reintentar</button>
          </div> : !users ? <LoadingScreen label="Cargando participantes." /> : <form onSubmit={(event) => {
            event.preventDefault()
            if (busy) return
            const fields = new FormData(event.currentTarget)
            void act('create', async () => {
              const name = String(fields.get('name')).trim()
              if (!name) throw new Error('Ingresá un nombre para el combate.')
              let map = selectedMap
              if (mapMode === 'new') {
                const draft = readMapDraft(fields)
                map = await saveMap(draft.image, draft.name, draft.dimensions)
                setMapId(map.id)
                setMapMode('saved')
              }
              await create(name, map, fields.getAll('playerIds').map(String))
            })
          }}>
            <label className="field encounter-name"><span>Nombre</span><input name="name" maxLength={100} required /></label>
            <div className="form-options encounter-map-options">
              <button type="button" className="button" disabled={!!busy} data-selected={mapMode === 'saved'} aria-pressed={mapMode === 'saved'}
                onClick={() => setMapMode('saved')}>
                <MapIcon aria-hidden="true" /><span>Cargar mapa</span>
                {mapMode === 'saved' && selectedMap && <small title={selectedMap.name}>{selectedMap.name}</small>}
              </button>
              <button type="button" className="button" disabled={!!busy} data-selected={mapMode === 'new'} aria-pressed={mapMode === 'new'}
                onClick={() => setMapMode('new')}>
                <Plus aria-hidden="true" /><span>Crear mapa</span>
              </button>
            </div>
            {mapMode === 'saved' && <label className="field"><span>Mapa guardado</span>
              <select value={mapId} disabled={!!busy} onChange={event => setMapId(event.target.value)}>
                <option value="">Tablero vacío</option>
                {maps.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>}
            {mapMode === 'new' && <MapCreateFields disabled={!!busy} />}
            <fieldset className="field encounter-participants"><legend>Participantes</legend>
              <div className="participant-list">
                {users.length === 0 && <p className="participant-empty muted">No hay otros usuarios registrados.</p>}
                {users.map(user => <label className="participant-row" key={user.id}>
                  <input className="sr-only" type="checkbox" name="playerIds" value={user.id} />
                  <span>{user.email}</span>
                  <Check size={16} aria-hidden="true" />
                </label>)}
              </div>
            </fieldset>
            {error && <p role="alert" className="form-feedback">{error}</p>}
            <div className="popup-actions"><button className="button primary" disabled={!!busy}>{busy === 'create' ? <LoadingIndicator label="Creando combate…" /> : 'Crear'}</button></div>
          </form>}
        </Popup>
      </div>
    </div>
    {error && <p role="alert" className="form-feedback">{error}</p>}
    {!encounters.length && <p className="muted">Todavía no guardaste combates.</p>}
    <div className="cloud-rows">{encounters.map((encounter) => <article className="cloud-card cloud-row" key={encounter.id}>
      <h2>{encounter.name}</h2>
      <button className="button primary" disabled={!!busy} onClick={() => void act(encounter.id, () => open(encounter.id))}>{busy === encounter.id ? <LoadingIndicator label="Abriendo combate…" /> : 'Abrir'}</button>
      {encounter.isDm && <button className="button danger" disabled={!!busy} onClick={() => {
        if (window.confirm('¿Eliminar el combate «' + encounter.name + '»?')) void act('remove', () => remove(encounter.id))
      }}>Eliminar</button>}
    </article>)}</div>
  </section>
}
