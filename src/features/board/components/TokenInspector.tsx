import { useRef, useState } from 'react'
import { ImagePlus, Settings, Trash2 } from 'lucide-react'
import { factions } from '../domain/demo'
import { formatDistance } from '../domain/geometry'
import { canMoveToken, remainingMovement } from '../domain/movement'
import type { Asset, Faction, Token } from '../domain/types'
import type { Character } from '../../characters/models'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage } from '../persistence/images'
import { NumberField, Popup } from '../../../shared/components/Controls'
import { IconButton } from '../../../shared/components/IconButton'

type UploadPortrait = (file: File) => Promise<Asset>
export type TokenOptions = {
  characters?: Character[]
  uploadPortrait?: UploadPortrait
  openSheet?(character: Character): void
}

export function FactionOptions() {
  return (['player', 'ally', 'enemy'] as const).map(key => <option key={key} value={key}>{factions[key].label}</option>)
}

export function TokenInspector({ characters, uploadPortrait, openSheet }: TokenOptions) {
  const { combat, selectedId, ready, dragging } = useCombat()
  const token = combat.tokens.find(item => item.id === selectedId)
  return <Popup key={token?.id} title={token?.name ?? 'Configurar ficha'} anchor={open =>
    <IconButton icon={Settings} label="Configurar ficha seleccionada" disabled={!ready || dragging || !token || !canMoveToken(combat, token)} onClick={open} />
  }>
    {close => token && <Inspector token={token} character={characters?.find(character => character.id === token.characterId)}
      uploadPortrait={uploadPortrait} openSheet={openSheet} close={close} />}
  </Popup>
}

function Inspector({ token, character, openSheet, uploadPortrait, close }: {
  token: Token; character?: Character; close(): void;
  openSheet?(character: Character): void; uploadPortrait?: UploadPortrait
}) {
  const { combat, update, remove, move, resetMovement, ignoreMovement, setIgnoreMovement } = useCombat()
  const canEdit = !combat.access || combat.access.isDm
  const file = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState('')
  const moveAxis = (axis: 'x' | 'y', value: number) => {
    const destination = { ...token.position, [axis]: value }
    const confirmed = move(token.id, destination)
    if (confirmed?.[axis] === value) {
      setFeedback('')
      return true
    }
    setFeedback('No se pudo mover la ficha. Revisá el movimiento disponible y la coordenada.')
    return false
  }
  return <div className="inspector">
    {canEdit && !token.characterId && <label className="field"><span>Nombre</span>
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
      {openSheet && <button className="button" type="button" onClick={() => { close(); openSheet(character) }}>Abrir ficha PDF</button>}
    </>}
    {canEdit && <label className="field"><span>Tipo de ficha</span>
      <select value={token.faction} onChange={(event) => update(token.id, { faction: event.target.value as Faction })}><FactionOptions /></select>
    </label>}
    <div className="field-grid">
      {!canEdit || character?.stats.speed != null ? <p className="field">Movimiento de la ficha <span>{formatDistance(token.speed)}</span></p>
        : <NumberField label="Movimiento (pies)" value={token.speed} min={0} max={1000} decimal onChange={(speed) => update(token.id, { speed })} />}
      <NumberField label="Posición X (px)" value={token.position.x} decimal onChange={(x) => moveAxis('x', x)} />
      <NumberField label="Posición Y (px)" value={token.position.y} decimal onChange={(y) => moveAxis('y', y)} />
    </div>
    <div className="movement-controls">
      <output aria-live="polite">Disponible {formatDistance(remainingMovement(token))}</output>
      {canEdit && <button className="button" type="button" disabled={token.movementSpent === 0} onClick={() => resetMovement(token.id)}>
        Reiniciar movimiento
      </button>}
      {!combat.access && <label className="check-row">
        <input type="checkbox" checked={ignoreMovement} onChange={(event) => setIgnoreMovement(event.target.checked)} />
        Reubicar fichas sin gastar movimiento
      </label>}
    </div>
    <input type="file" ref={file} hidden aria-label="Archivo de la imagen" accept="image/*"
      onChange={async (event) => {
        const portrait = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!portrait) return
        setFeedback('')
        try {
          await inspectImage(portrait)
          const asset = uploadPortrait ? await uploadPortrait(portrait) : registerImage(portrait)
          if (!useCombat.getState().combat.tokens.some(({ id }) => id === token.id)) return
          update(token.id, { portrait: asset })
        } catch (error) {
          setFeedback(error instanceof Error ? error.message : 'No se pudo cargar la imagen.')
        }
      }}
    />
    {feedback && <p role="alert" className="form-feedback">{feedback}</p>}
    {canEdit && <div className="inspector-actions">
      {!token.characterId && <button className="button" type="button" onClick={() => file.current?.click()}><ImagePlus size={15} aria-hidden="true" /> Cambiar imagen</button>}
      <Popup title="Eliminar ficha" anchor={(open) => <IconButton icon={Trash2} className="danger" label="Eliminar ficha" onClick={open} />}>
        {(closeConfirmation) => <>
          <p className="muted">¿Querés sacar a {token.name} del combate?</p>
          <div className="popup-actions">
            <button className="button" type="button" onClick={closeConfirmation}>Cancelar</button>
            <button className="button danger" type="button" onClick={() => { closeConfirmation(); close(); remove(token.id) }}>Eliminar ficha</button>
          </div>
        </>}
      </Popup>
    </div>}
  </div>
}
