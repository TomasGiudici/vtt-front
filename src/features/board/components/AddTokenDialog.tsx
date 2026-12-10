import { useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { tokenSizePixels, defaultFeetPerPixel } from '../domain/scale'
import type { Faction, Token } from '../domain/types'
import { useCombat } from '../state/combatStore'
import { inspectImage, registerImage } from '../persistence/images'
import { Popup } from '../../../shared/components/Controls'
import { IconButton } from '../../../shared/components/IconButton'
import { FactionOptions, type TokenOptions } from './TokenInspector'

export function AddTokenDialog({ characters: roster = [], uploadPortrait }: TokenOptions) {
  const { combat, ready, dragging } = useCombat()
  const player = combat.access?.isDm === false
  const characters = player ? roster.filter(character => !combat.tokens.some(token => token.characterId === character.id)) : roster
  const disabled = !ready || dragging || (player && !characters.length)
  const [feedback, setFeedback] = useState('')
  const [characterId, setCharacterId] = useState('')
  const character = characters.find(({ id }) => id === characterId)
  return <Popup title="Nueva ficha" anchor={(open) => <IconButton icon={Plus} label="Nueva ficha"
    onClick={() => { setFeedback(''); setCharacterId(''); open() }} disabled={disabled} />}>
    {(close) => <form onSubmit={async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const form = event.currentTarget
      const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
      const data = new FormData(form)
      if (player && !character) { setFeedback('Elegí un personaje para agregar su ficha.'); return }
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
        add({ id: crypto.randomUUID(), name: title, faction: player ? 'player' : data.get('faction') as Faction,
          speed: character?.stats.speed ?? 30, sizePx: tokenSizePixels(defaultFeetPerPixel), portrait, position, movementSpent: 0,
          characterId: character?.id, ownerId: character ? combat.access?.actorId : undefined })
        form.reset()
        close()
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : 'No se pudo crear la ficha.')
      } finally {
        submit.disabled = false
      }
    }}>
      {!!characters.length && <label className="field"><span>Personaje</span>
        <select required={player} value={characterId} onChange={(event) => setCharacterId(event.target.value)}>
          <option value="">{player ? 'Elegí tu personaje' : 'Ficha personalizada'}</option>
          {characters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {!player && !character && <label className="field"><span>Nombre</span><input name="name" required maxLength={60} placeholder="Ej. Guardián de la cripta" /></label>}
      {!player && <label className="field"><span>Tipo de ficha</span><select name="faction"><FactionOptions /></select></label>}
      {!player && !character && <label className="field file-field"><span>Imagen</span><input type="file" name="portrait" accept="image/*" /></label>}
      {feedback && <p role="alert" className="form-feedback">{feedback}</p>}
      <div className="popup-actions">
        <button className="button" type="button" onClick={close}>Cancelar</button>
        <button className="button primary" type="submit">Agregar ficha</button>
      </div>
    </form>}
  </Popup>
}
