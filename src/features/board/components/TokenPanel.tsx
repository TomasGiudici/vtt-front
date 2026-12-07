import { useState } from 'react'
import type { FormEvent } from 'react'
import { Footprints, Plus, Shield, Swords } from 'lucide-react'
import { factions } from '../domain/demo'
import { tokenSizePixels, defaultFeetPerPixel } from '../domain/scale'
import type { Asset, Faction, Token } from '../domain/types'
import type { Character } from '../../characters/models'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage, useImage } from '../persistence/images'
import { Popup } from '../../../shared/components/Controls'

const factionKeys = ['player', 'ally', 'enemy'] as const
type UploadPortrait = (file: File) => Promise<Asset>

function Portrait({ token }: { token: Token }) {
  const image = useImage(token.portrait)
  return <span className={'portrait ' + token.faction} aria-hidden="true">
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

function SelectedToken({ token }: { token: Token }) {
  const image = useImage(token.portrait)
  return <section className="selected-token" aria-labelledby="selected-token-name">
    <h2 id="selected-token-name">{token.name}</h2>
    {image && <img src={image.src} alt="" />}
  </section>
}

export function TokenPanel({ characters = [], uploadPortrait }: {
  characters?: Character[]; uploadPortrait?: UploadPortrait
}) {
  const { combat, selectedId, select, setTool } = useCombat()
  const selected = combat.tokens.find((token) => token.id === selectedId)
  const icons = { ally: Shield, enemy: Swords }

  return <aside className="sidebar" aria-label="Fichas del combate">
    <section className="roster">
      <div className="panel-heading"><h2>Combatientes</h2><AddToken characters={characters} uploadPortrait={uploadPortrait} /></div>
      {factionKeys.map((faction) => {
        const tokens = combat.tokens.filter((token) => token.faction === faction)
        if (!tokens.length) return null
        const Icon = faction === 'player' ? null : icons[faction]
        return <div key={faction} className="roster-group">
          {Icon && <h3 className={faction + ' faction-text'}><Icon size={13} aria-hidden="true" /> {factions[faction].plural}<span>{tokens.length}</span></h3>}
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
    {selected && <SelectedToken key={selected.id} token={selected} />}
  </aside>
}
