import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Footprints, ImagePlus, Plus, Scan, Shield, Swords, Trash2, UsersRound } from 'lucide-react'
import { factions } from '../domain/demo'
import { formatDistance } from '../domain/geometry'
import { tokenSizePixels, defaultFeetPerPixel } from '../domain/scale'
import { remainingMovement } from '../domain/movement'
import type { Asset, Faction, Token } from '../domain/types'
import type { Character } from '../../characters/models'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage, useImage } from '../persistence/images'
import { NumberField, Popup } from '../../../shared/components/Controls'
import { IconButton } from '../../../shared/components/IconButton'

const factionKeys = ['player', 'ally', 'enemy'] as const
type UploadPortrait = (file: File) => Promise<Asset>

function Portrait({ token, large = false }: { token: Token; large?: boolean }) {
  const image = useImage(token.portrait)
  return <span className={'portrait ' + (large ? 'portrait-large ' : '') + token.faction} aria-hidden="true">
    {image ? <img src={image.src} alt="" /> : token.name.slice(0, 2).toUpperCase()}
  </span>
}

function FactionOptions() {
  return factionKeys.map((key) => <option key={key} value={key}>{factions[key].label}</option>)
}

function AddToken({ characters, uploadPortrait }: { characters: Character[]; uploadPortrait?: UploadPortrait }) {
  const ready = useCombat((state) => state.ready)
  const [feedback, setFeedback] = useState('')
  const [characterId, setCharacterId] = useState('')
  const character = characters.find(({ id }) => id === characterId)
  return <Popup title="Nueva ficha" anchor={(open) => <button className="button primary" type="button" onClick={() => { setFeedback(''); setCharacterId(''); open() }} disabled={!ready}>
    <Plus size={16} aria-hidden="true" /> Nueva ficha
  </button>}>
    {(close) => <form onSubmit={async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const form = event.currentTarget
      const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
      const data = new FormData(form)
      const title = character?.name ?? String(data.get('name')).trim()
      if (!title) { setFeedback('Ingresá un nombre para la ficha.'); return }
      const image = data.get('portrait')
      let portrait: Token['portrait'] = character ? { source: 'remote', id: character.imageId } : undefined
      const originCombat = useCombat.getState().combat.id
      submit.disabled = true
      try {
        if (image instanceof File && image.size) {
          await inspectImage(image)
          portrait = uploadPortrait ? await uploadPortrait(image) : registerImage(image)
        }
        const { add, combat } = useCombat.getState()
        if (combat.id !== originCombat) return
        const footprint = tokenSizePixels(combat.feetPerPixel)
        const position = { x: (combat.map?.width ?? 1536) / 2, y: (combat.map?.height ?? 1024) / 2 }
        const overlaps = () => combat.tokens.some((token) =>
          Math.abs(position.x - token.position.x) < footprint && Math.abs(position.y - token.position.y) < footprint)
        for (let attempt = 0; attempt < combat.tokens.length * 2 && overlaps(); attempt++) position.y += footprint
        add({ id: crypto.randomUUID(), name: title, faction: data.get('faction') as Faction,
          speed: character?.stats.speed ?? Number(data.get('speed')), sizePx: tokenSizePixels(defaultFeetPerPixel), portrait, position, movementSpent: 0,
          characterId: character?.id })
        form.reset()
        close()
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : 'No se pudo crear la ficha.')
      } finally {
        submit.disabled = false
      }
    }}>
      {!!characters.length && <label className="field"><span>Personaje</span>
        <select value={characterId} onChange={(event) => setCharacterId(event.target.value)}>
          <option value="">Ficha personalizada</option>
          {characters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {!character && <label className="field"><span>Nombre</span><input name="name" required maxLength={60} placeholder="Ej. Guardián de la cripta" /></label>}
      <label className="field"><span>Tipo de ficha</span><select name="faction"><FactionOptions /></select></label>
      <label className="field"><span>Movimiento (pies)</span><input key={characterId} name="speed" type="number" defaultValue={character?.stats.speed ?? 30}
        readOnly={character?.stats.speed != null} min="0" max="1000" step="any" required /></label>
      {!character && <label className="field file-field"><span>Retrato</span><input type="file" name="portrait" accept="image/*" /></label>}
      {feedback && <p role="alert" className="form-feedback">{feedback}</p>}
      <div className="popup-actions">
        <button className="button" type="button" onClick={close}>Cancelar</button>
        <button className="button primary" type="submit">Agregar ficha</button>
      </div>
    </form>}
  </Popup>
}

function Inspector({ token, report, character, openSheet, uploadPortrait }: {
  token: Token; report(message: string): void; character?: Character;
  openSheet?(character: Character): void; uploadPortrait?: UploadPortrait
}) {
  const { update, remove, move, resetMovement, ignoreMovement, setIgnoreMovement } = useCombat()
  const file = useRef<HTMLInputElement>(null)
  const moveAxis = (axis: 'x' | 'y', value: number) => {
    const destination = { ...token.position, [axis]: value }
    const confirmed = move(token.id, destination)
    if (confirmed?.[axis] === value) return true
    report('No se pudo mover la ficha. Revisá el movimiento disponible y la coordenada.')
    return false
  }
  return <div className="inspector">
    <div className="inspector-identity">
      <Portrait token={token} large />
      <div><strong>{token.name}</strong><span className={token.faction + ' faction-text'}>{factions[token.faction].label}</span></div>
    </div>
    {!character && <label className="field"><span>Nombre</span>
      <input key={token.name} defaultValue={token.name} aria-label="Nombre de la ficha" maxLength={60}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
        onBlur={(event) => {
          const name = event.currentTarget.value.trim()
          event.currentTarget.value = name || token.name
          if (name && name !== token.name) update(token.id, { name })
        }} />
    </label>}
    {character && <>
      {character.stats.hp != null && <p className="muted">PG {character.stats.hp}{character.stats.maxHp != null ? ' / ' + character.stats.maxHp : ''}
        {character.stats.temporaryHp ? ' · ' + character.stats.temporaryHp + ' temporales' : ''}</p>}
      <button className="button" type="button" onClick={() => openSheet?.(character)}>Abrir ficha PDF</button>
    </>}
    <label className="field"><span>Tipo de ficha</span>
      <select value={token.faction} onChange={(event) => update(token.id, { faction: event.target.value as Faction })}><FactionOptions /></select>
    </label>
    <div className="field-grid">
      {character?.stats.speed != null ? <p className="field">Movimiento de la ficha <span>{formatDistance(token.speed)}</span></p>
        : <NumberField label="Movimiento (pies)" value={token.speed} min={0} max={1000} decimal onChange={(speed) => update(token.id, { speed })} />}
      <NumberField label="Posición X (px)" value={token.position.x} decimal onChange={(x) => moveAxis('x', x)} />
      <NumberField label="Posición Y (px)" value={token.position.y} decimal onChange={(y) => moveAxis('y', y)} />
    </div>
    <div className="movement-controls">
      <output aria-live="polite">Disponible {formatDistance(remainingMovement(token))}</output>
      <button className="button" type="button" disabled={token.movementSpent === 0} onClick={() => resetMovement(token.id)}>
        Reiniciar movimiento
      </button>
      <label className="check-row">
        <input type="checkbox" checked={ignoreMovement} onChange={(event) => setIgnoreMovement(event.target.checked)} />
        Reubicar fichas sin gastar movimiento
      </label>
    </div>
    <input type="file" ref={file} hidden aria-label="Archivo del retrato" accept="image/*"
      onChange={async (event) => {
        const portrait = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!portrait) return
        try {
          await inspectImage(portrait)
          const asset = uploadPortrait ? await uploadPortrait(portrait) : registerImage(portrait)
          if (!useCombat.getState().combat.tokens.some(({ id }) => id === token.id)) return
          update(token.id, { portrait: asset })
        } catch (error) {
          report(error instanceof Error ? error.message : 'No se pudo cargar el retrato.')
        }
      }}
    />
    <div className="inspector-actions">
      {!character && <button className="button" type="button" onClick={() => file.current?.click()}><ImagePlus size={15} aria-hidden="true" /> Cambiar retrato</button>}
      <Popup title="Eliminar ficha" anchor={(open) => <IconButton icon={Trash2} className="danger" label="Eliminar ficha" onClick={open} />}>
        {(close) => <>
          <p className="muted">¿Querés sacar a {token.name} del combate?</p>
          <div className="popup-actions">
            <button className="button" type="button" onClick={close}>Cancelar</button>
            <button className="button danger" type="button" onClick={() => { close(); remove(token.id) }}>Eliminar ficha</button>
          </div>
        </>}
      </Popup>
    </div>
  </div>
}

export function TokenPanel({ report, characters = [], uploadPortrait, openSheet }: {
  report(message: string): void; characters?: Character[]; uploadPortrait?: UploadPortrait; openSheet?(character: Character): void
}) {
  const { combat, selectedId, select, setTool } = useCombat()
  const selected = combat.tokens.find((token) => token.id === selectedId)
  const icons = { player: UsersRound, ally: Shield, enemy: Swords }

  return <aside className="sidebar" aria-label="Fichas del combate">
    <section className="roster">
      <div className="panel-heading"><h2>Combatientes</h2><AddToken characters={characters} uploadPortrait={uploadPortrait} /></div>
      {factionKeys.map((faction) => {
        const tokens = combat.tokens.filter((token) => token.faction === faction)
        if (!tokens.length) return null
        const Icon = icons[faction]
        return <div key={faction} className="roster-group">
          <h3 className={faction + ' faction-text'}><Icon size={13} aria-hidden="true" /> {factions[faction].plural}<span>{tokens.length}</span></h3>
          <ul>{tokens.map((token) => <li key={token.id}><button
            className="roster-item" type="button" aria-pressed={selectedId === token.id} title={token.name}
            onClick={() => { select(token.id); setTool('select') }}>
            <Portrait token={token} />
            <span className="roster-name">{token.name}</span>
            <span className="roster-speed"><Footprints size={12} aria-hidden="true" /> {token.speed} pies</span>
          </button></li>)}</ul>
        </div>
      })}
      {!combat.tokens.length && <p className="muted empty-roster">Agregá una ficha para empezar.</p>}
    </section>
    <section className="properties" aria-label="Propiedades de la ficha">
      <h2>Propiedades</h2>
      {selected ? <Inspector key={selected.id} token={selected} report={report} uploadPortrait={uploadPortrait}
        character={characters.find(({ id }) => id === selected.characterId)} openSheet={openSheet} />
        : <div className="empty-inspector"><Scan size={23} strokeWidth={1.3} aria-hidden="true" />
          <p>Seleccioná una ficha</p><span>Hacé clic en el tablero o en la lista.</span>
        </div>}
    </section>
  </aside>
}

