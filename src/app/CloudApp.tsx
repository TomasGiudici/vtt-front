import { clearPrivateAssets } from '../shared/services/privateFiles'
import { LoadingScreen } from '../shared/components/LoadingScreen'
import { IconButton } from '../shared/components/IconButton'
import { ArrowLeft, X } from 'lucide-react'
import { useScreenImages } from '../shared/services/useImage'
import engraving from '../shared/styles/art/observatory.svg'
import seal from '../shared/styles/art/seal.svg'
import { characterApi } from '../features/characters/api'
import { loadSheet } from '../features/character-sheet/api'
import { watchEncounter } from '../features/encounters/events'
import { encounterApi } from '../features/encounters/api'
import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { defaultFeetPerPixel } from '../features/board/domain/scale'
import type { Asset, Combat } from '../features/board/domain/types'
import { clearSavedCombat, flushCombat, openSavedCombat, replaceSavedCombat, refreshCombatCharacters, rollbackRejectedMove, useCombat } from '../features/board/state/combatStore'
import { combatRepository } from '../features/board/persistence/combatRepository'
import { BoardView } from '../features/board/components/BoardView'
import { AuthScreen } from '../features/auth/AuthScreen'
import { CharacterActions, Characters } from '../features/characters/Characters'
import { Maps } from '../features/maps/Maps'
import { mapApi, uploadMap } from '../features/maps/api'
import { Encounters } from '../features/encounters/Encounters'
import { api, ApiError, auth, messageOf } from '../shared/services/api'
import { fromEncounter } from '../features/encounters/models'
import type { Encounter, SavedEncounter } from '../features/encounters/models'
import type { Character } from '../features/characters/models'
import { mapAsset, mapDimensions, mapGrid, type MapDimensions, type SavedMap } from '../features/maps/models'

const SheetViewer = lazy(() => import('../features/character-sheet/SheetViewer').then((module) => ({ default: module.SheetViewer })))

class SheetErrorBoundary extends Component<{ onClose(): void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <div className="sheet-opening">
      <p className="sheet-message" role="alert">No se pudo abrir el visor de la ficha.</p>
      <IconButton icon={X} label="Cerrar ficha" onClick={this.props.onClose} />
    </div> : this.props.children
  }
}

type Section = 'characters' | 'maps' | 'encounters'
type Page = Section | 'board'
const sections: { id: Section; label: string }[] = [
  { id: 'characters', label: 'Mis personajes' }, { id: 'maps', label: 'Mapas' },
  { id: 'encounters', label: 'Combates' },
]

function upsert<T extends { id: string }>(items: T[], value: T, insertAt: 'start' | 'end' = 'start') {
  if (items.some(({ id }) => id === value.id)) return items.map(item => item.id === value.id ? value : item)
  return insertAt === 'end' ? [...items, value] : [value, ...items]
}

async function uploadPortrait(image: File): Promise<Asset> {
  const form = new FormData()
  form.set('image', image)
  const { id } = await encounterApi.uploadPortrait(form)
  return { source: 'remote', id }
}

async function localImage(asset: Asset, name: string) {
  let image: Blob | undefined
  if (asset.source === 'local') image = await combatRepository.readImage(asset.id)
  if (asset.source === 'bundled') {
    const response = await fetch(import.meta.env.BASE_URL + asset.path)
    if (response.ok) image = await response.blob()
  }
  if (!image) throw new Error('Falta la imagen local «' + name + '». El combate original quedó en el navegador.')
  return new File([image], name, { type: image.type || 'image/jpeg' })
}

function SessionApp({ session }: { session: Session }) {
  const [page, setPage] = useState<Page>('characters')
  const [characters, setCharacters] = useState<Character[]>([])
  const [maps, setMaps] = useState<SavedMap[]>([])
  const [encounters, setEncounters] = useState<SavedEncounter[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [pagePending, setPagePending] = useState(false)
  const navigationRequest = useRef<AbortController | undefined>(undefined)
  const [admin, setAdmin] = useState(false)
  const [usage, setUsage] = useState<number>()
  const [sheetOpening, setSheetOpening] = useState<{
    character: Character
    request: AbortController
    content: ReturnType<typeof loadSheet>
  }>()
  const sheet = sheetOpening?.character
  const sheetRequest = sheetOpening?.request
  useEffect(() => () => sheetRequest?.abort(), [sheetRequest])
  const [openId, setOpenId] = useState<string>()
  const [opening, setOpening] = useState<{ id: string; request: AbortController }>()
  const openVersion = useRef<{ id: string; revision: number } | undefined>(undefined)
  const [conflict, setConflict] = useState(false)
  const sheetDialog = useRef<HTMLDialogElement>(null)
  const active = useRef(true)
  const characterRefresh = useRef(0)

  useEffect(() => () => opening?.request.abort(), [opening])

  function syncCharacters(all: Character[]) {
    setCharacters(all)
    refreshCombatCharacters(all.map(({ id, name, imageId }) => ({ characterId: id, name, portrait: { source: 'remote', id: imageId } })),
      new Map(all.flatMap(({ id, stats }) => stats.speed == null ? [] : [[id, stats.speed]])))
  }

  async function refreshCharacters() {
    const request = ++characterRefresh.current
    try {
      const all = await characterApi.list()
      if (active.current && request === characterRefresh.current) syncCharacters(all)
    } catch (failure) {
      if (active.current) setError(messageOf(failure))
    }
  }

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [profile, roster, availableMaps, availableEncounters] = await Promise.all([
        api<{ admin: boolean }>('/me'), characterApi.list(), mapApi.list(),
        encounterApi.list(),
      ])
      if (!active.current) return
      setAdmin(profile.admin)
      setCharacters(roster)
      setMaps(availableMaps)
      setEncounters(availableEncounters)
    } catch (failure) {
      if (active.current) setError(messageOf(failure))
    } finally {
      if (active.current) setLoading(false)
    }
  }

  useEffect(() => {
    active.current = true
    void load()
    function warn(event: BeforeUnloadEvent) {
      if (useCombat.getState().ready && useCombat.getState().saveStatus !== 'saved') event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      active.current = false
      navigationRequest.current?.abort()
      window.removeEventListener('beforeunload', warn)
      clearPrivateAssets()
      clearSavedCombat()
    }
  }, [session.user.id])

  useEffect(() => {
    if (sheet && !sheetDialog.current?.open) sheetDialog.current?.showModal()
  }, [sheet])

  useEffect(() => {
    const version = openVersion.current
    if (page !== 'board' || !openId || version?.id !== openId) return
    const request = new AbortController()
    let pending = false
    let pushed: Encounter | undefined
    let reading = false
    let retry: number | undefined

    function removed() {
      if (request.signal.aborted || openVersion.current !== version) return
      setError('El combate ya no está disponible.')
      if (useCombat.getState().saveStatus !== 'saved') return
      openVersion.current = undefined
      clearSavedCombat()
      setOpenId(undefined)
      setEncounters(items => items.filter(item => item.id !== openId))
      setPage('encounters')
    }

    async function refresh() {
      const board = useCombat.getState()
      if (!pending || reading || retry !== undefined || request.signal.aborted ||
        openVersion.current !== version || board.saveStatus !== 'saved' || board.dragging) return
      const snapshot = pushed
      pending = false
      pushed = undefined
      reading = true
      try {
        const latest = snapshot ?? await encounterApi.get(openId!, request.signal)
        if (request.signal.aborted || openVersion.current !== version || latest.revision <= version!.revision) return
        const current = useCombat.getState()
        if (current.saveStatus !== 'saved' || current.dragging) {
          pending = true
          return
        }
        version!.revision = latest.revision
        const combat = fromEncounter(latest, session.user.id)
        replaceSavedCombat(combat)
        setEncounters(items => upsert(items, { ...latest, isDm: combat.access?.isDm }))
      } catch (failure) {
        if (request.signal.aborted) return
        if (failure instanceof ApiError && failure.status === 404) {
          pending = false
          removed()
        } else {
          pending = true
          retry = window.setTimeout(() => { retry = undefined; void refresh() }, 1500)
        }
      } finally {
        reading = false
        void refresh()
      }
    }

    const stop = watchEncounter(openId, snapshot => {
      if (snapshot?.id === openId && Number.isInteger(snapshot.revision)) {
        if (snapshot.revision <= version.revision) return
        if (!pushed || snapshot.revision > pushed.revision) pushed = snapshot
      } else {
        pushed = undefined
      }
      pending = true
      void refresh()
    }, removed)
    const unsubscribe = useCombat.subscribe(() => { void refresh() })
    return () => {
      request.abort()
      window.clearTimeout(retry)
      unsubscribe()
      stop()
    }
  }, [openId, page])

  const requireSaved = async () => {
    if (!await flushCombat()) throw new Error('Hay cambios pendientes en el tablero. Volvé al tablero y reintentá el guardado.')
  }

  function openBoard(encounter: Encounter) {
    if (!active.current) return
    cancelNavigation()
    const version = { id: encounter.id, revision: encounter.revision }
    openVersion.current = version
    setConflict(false)
    const combat = fromEncounter(encounter, session.user.id)
    openSavedCombat(combat, async (draft) => {
      try {
        const response = await encounterApi.save(encounter.id, draft, version.revision)
        version.revision = response.revision
        if (active.current) setEncounters((items) => upsert(items, {
          id: draft.id, name: draft.name, updatedAt: new Date().toISOString(), mapId: draft.map?.id ?? null, isDm: draft.access?.isDm,
        }))
      } catch (failure) {
        if (active.current && openVersion.current === version) {
          if (failure instanceof ApiError && [400, 403, 409].includes(failure.status)) rollbackRejectedMove(draft)
          if (failure instanceof ApiError && failure.status === 409) setConflict(true)
          setError(messageOf(failure))
        }
        throw failure
      }
    })
    setOpenId(encounter.id)
    setPage('board')
  }

  async function recoverBoard() {
    const version = openVersion.current
    if (!version || !window.confirm('¿Descartar los cambios locales sin guardar y cargar la última versión?')) return
    try {
      await flushCombat()
      const latest = await encounterApi.get(version.id)
      if (!active.current || openVersion.current !== version || useCombat.getState().saveStatus !== 'error') return
      version.revision = latest.revision
      const combat = fromEncounter(latest, session.user.id)
      replaceSavedCombat(combat)
      setEncounters(items => upsert(items, { ...latest, isDm: combat.access?.isDm }))
      setConflict(false)
      setError('')
    } catch (failure) {
      if (active.current) setError(messageOf(failure))
    }
  }

  async function open(id: string) {
    if (id === openId) { setPage('board'); return }
    const request = new AbortController()
    setError('')
    setOpening({ id, request })
    try {
      await requireSaved()
      if (request.signal.aborted || !active.current) return
      const encounter = await encounterApi.get(id, request.signal)
      if (!request.signal.aborted) openBoard(encounter)
    } catch (failure) {
      if (!request.signal.aborted && active.current) setError(messageOf(failure))
    } finally {
      if (active.current) setOpening(current => current?.request === request ? undefined : current)
    }
  }

  async function create(draft: Combat, playerIds: string[] = []) {
    const encounter = await encounterApi.create(draft, playerIds)
    setEncounters((items) => upsert(items, { ...encounter, isDm: true }))
    openBoard(encounter)
  }

  async function createEncounter(name: string, map?: SavedMap, playerIds: string[] = []) {
    await requireSaved()
    await create({ id: '', name, map: map ? mapAsset(map) : null, tokens: [], feetPerPixel: defaultFeetPerPixel, grid: map && mapGrid(map) }, playerIds)
  }

  async function saveMap(file: File | undefined, name: string, dimensions: MapDimensions) {
    const map = await uploadMap(file, name, { dimensions })
    if (active.current) setMaps(items => upsert(items, map))
    return map
  }

  async function importLocal() {
    await requireSaved()
    const local = await combatRepository.read()
    if (!local) throw new Error('No hay un tablero guardado en este navegador y puerto.')
    const savedMap = local.map ? await saveMap(
      local.map.asset ? await localImage(local.map.asset, local.name + '.jpg') : undefined,
      local.name, mapDimensions(local.map, local.feetPerPixel),
    ) : undefined
    const tokens: Combat['tokens'] = []
    for (const token of local.tokens) {
      const portrait = token.portrait?.source === 'local'
        ? await uploadPortrait(await localImage(token.portrait, token.name + '.jpg')) : token.portrait
      tokens.push({ ...token, id: crypto.randomUUID(), portrait })
    }
    await create({ ...local, name: local.name + ' (importado)', map: savedMap ? mapAsset(savedMap) : null, tokens })
  }

  function useMap(map: SavedMap) {
    const { combat, change } = useCombat.getState()
    if (!combat.access?.isDm) return
    change({ map: mapAsset(map), grid: mapGrid(map) })
    setPage('board')
  }

  function saveCharacter(character: Character) {
    ++characterRefresh.current
    syncCharacters(upsert(characters, character, 'end'))
    setSheetOpening(current => current?.character.id === character.id ? { ...current, character } : current)
  }

  async function removeCharacter(id: string) {
    await requireSaved()
    await characterApi.remove(id)
    ++characterRefresh.current
    syncCharacters(characters.filter((character) => character.id !== id))
    closeSheet()
  }

  function openSheet(character: Character) {
    sheetOpening?.request.abort()
    const request = new AbortController()
    const content = loadSheet(character.id, request.signal)
    // The request can fail before the lazy viewer is mounted to display the error.
    void content.catch(() => {})
    setSheetOpening({ character, request, content })
  }

  function closeSheet() {
    sheetOpening?.request.abort()
    sheetDialog.current?.close()
    setSheetOpening(undefined)
  }

  function cancelNavigation() {
    navigationRequest.current?.abort()
    navigationRequest.current = undefined
    setPagePending(false)
  }

  function navigate(next: Section) {
    opening?.request.abort()
    setOpening(undefined)
    cancelNavigation()
    setPage(next)
    if (loading || (next !== 'maps' && next !== 'encounters')) return

    const request = new AbortController()
    navigationRequest.current = request
    setPagePending(true)
    const refresh = next === 'maps'
      ? mapApi.list(request.signal).then(items => { if (!request.signal.aborted) setMaps(items) })
      : encounterApi.list(request.signal).then(items => { if (!request.signal.aborted) setEncounters(items) })
    void refresh.catch(failure => {
      if (!request.signal.aborted) setError(messageOf(failure))
    }).finally(() => {
      if (request.signal.aborted) return
      navigationRequest.current = undefined
      setPagePending(false)
    })
  }

  const screenReady = !loading && !pagePending
  const showingBoard = !!opening || page === 'board'
  const section = showingBoard ? 'encounters' : page
  const board = useCombat((state) => state.combat)
  return <div className="cloud-app">
    <nav className="cloud-nav" aria-label="Cielo Gris">
      <span className="brand-name">Cielo Gris</span>
      {sections.map(({ id, label }) => <button key={id} className="button" aria-current={section === id ? 'page' : undefined}
        onClick={() => navigate(id)}>{label}</button>)}
      {showingBoard && <button className="button" onClick={() => navigate('encounters')}>
        <ArrowLeft size={16} aria-hidden="true" /> Volver a combates
      </button>}
      {admin && <button className="button" onClick={() => void api<{ bytes: number }>('/files/usage')
        .then(({ bytes }) => setUsage(bytes)).catch((failure) => setError(messageOf(failure)))}>Almacenamiento</button>}
      <button className="button signout" onClick={() => void (async () => {
        try {
          await requireSaved()
          const { error: failure } = await auth!.auth.signOut({ scope: 'local' })
          if (failure) throw failure
        } catch (failure) { setError(messageOf(failure)) }
      })()}>Cerrar sesión</button>
    </nav>
    {error && <div className="cloud-notice" role="alert">{error} <button className="button" onClick={() => setError('')}>Cerrar</button></div>}
    {usage !== undefined && <div className="cloud-notice" role="status">
      Archivos registrados · {(usage / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 2 })} MB
      <button className="button" onClick={() => setUsage(undefined)}>Cerrar</button>
    </div>}
    {(loading || (pagePending && page === 'encounters')) && <LoadingScreen label={loading ? 'Cargando campaña.' : 'Cargando combates.'} />}
    {!loading && error && !openId && <button className="button cloud-reload" onClick={() => void load()}>Volver a cargar</button>}
    {screenReady && page === 'characters' && <Characters characters={characters} openSheet={openSheet} changed={saveCharacter} />}
    {!loading && page === 'maps' && <Maps maps={maps} refreshing={pagePending} useMap={openId && board.access?.isDm ? useMap : undefined} changed={(map) => {
      setMaps((items) => upsert(items, map))
      if (board.access?.isDm && board.map?.id === map.id) useCombat.getState().change({ map: mapAsset(map) })
    }} remove={async (id) => {
      await requireSaved()
      await mapApi.remove(id)
      setMaps((items) => items.filter((map) => map.id !== id))
      setEncounters((items) => items.filter((encounter) => encounter.mapId !== id))
      if (useCombat.getState().combat.map?.id === id) {
        clearSavedCombat()
        setOpenId(undefined)
        setPage((current) => current === 'board' ? 'encounters' : current)
      }
    }} />}
    {screenReady && !showingBoard && page === 'encounters' && <Encounters currentUser={session.user.id} maps={maps} encounters={encounters}
      create={createEncounter} saveMap={saveMap} open={open} importLocal={importLocal} remove={async (id) => {
        await requireSaved()
        await encounterApi.remove(id)
        if (id === openId) { clearSavedCombat(); setOpenId(undefined) }
        setEncounters((items) => items.filter((encounter) => encounter.id !== id))
      }} />}
    {screenReady && (opening || (page === 'board' && openId)) && <BoardView key={opening?.id ?? openId} live opening={!!opening} recover={conflict ? recoverBoard : undefined}
      savedMapPicker={<label className="field"><span>Mapa guardado</span><select value={board.map?.id ?? ''} onFocus={() => {
        void mapApi.list().then(setMaps).catch((failure) => setError(messageOf(failure)))
      }} onChange={(event) => {
        const map = maps.find(({ id }) => id === event.target.value)
        if (map) useMap(map)
        else useCombat.getState().change({ map: null })
      }}>
        <option value="">Sin mapa</option>
        {board.map?.id && !maps.some(map => map.id === board.map?.id) && <option value={board.map.id}>Mapa del combate</option>}
        {maps.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select></label>}
      uploadMap={async (file, name, dimensions) => {
        const map = await saveMap(file, name, dimensions)
        if (active.current && useCombat.getState().combat.id === openId) useMap(map)
      }}
      tokenOptions={{ characters, uploadPortrait, openSheet }}
    />}
    {sheetOpening && sheet && <dialog className={'sheet-dialog ' + (page === 'board' ? 'sheet-aside' : '')} ref={sheetDialog}
      aria-label={'Ficha de ' + sheet.name} onCancel={(event) => event.preventDefault()}>
      <SheetErrorBoundary key={sheet.id} onClose={closeSheet}>
        <Suspense fallback={<div className="sheet-opening">
          <LoadingScreen label="Cargando visor." />
          <IconButton icon={X} label="Cerrar ficha" onClick={closeSheet} />
        </div>}>
          <SheetViewer character={sheet} content={sheetOpening.content} onClose={closeSheet} onSaved={() => void refreshCharacters()}
            characterActions={page === 'characters' && <CharacterActions character={sheet} changed={saveCharacter} remove={removeCharacter} />} />
        </Suspense>
      </SheetErrorBoundary>
    </dialog>}
  </div>
}

export default function CloudApp() {
  const [session, setSession] = useState<Session | null>()
  const artwork = useScreenImages([engraving, seal], 'public')
  useEffect(() => {
    const { data } = auth!.auth.onAuthStateChange((_event, updated) => setSession(updated))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined || artwork.loading) return <LoadingScreen fullPage label="Abriendo Cielo Gris." />
  return session ? <SessionApp key={session.user.id} session={session} /> : <AuthScreen />
}
