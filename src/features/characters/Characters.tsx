import { characterApi } from './api'
import { useState } from 'react'
import { useImage } from '../../shared/services/useImage'
import { Popup } from '../../shared/components/Controls'
import { messageOf } from '../../shared/services/api'
import type { Character } from './models'

function CharacterEditor({ character, changed }: { character?: Character; changed(character: Character): void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <Popup title={character ? 'Editar personaje' : 'Nuevo personaje'} anchor={(open) =>
    <button className={'button ' + (!character ? 'primary' : '')} onClick={() => { setError(''); open() }}>
      {character ? 'Editar' : 'Nuevo personaje'}
    </button>}>
    {(close) => <form onSubmit={async (event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const image = data.get('image')
      if (image instanceof File && image.size === 0) data.delete('image')
      setBusy(true)
      setError('')
      try {
        const saved = await characterApi.save(data, character?.id)
        changed(saved)
        close()
      } catch (failure) { setError(messageOf(failure)) }
      finally { setBusy(false) }
    }}>
      <label className="field"><span>Nombre</span><input name="name" defaultValue={character?.name} maxLength={100} required /></label>
      <label className="field"><span>{character ? 'Cambiar imagen' : 'Imagen'}</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required={!character} /></label>
      {!character && <label className="field"><span>Ficha PDF</span><input name="pdf" type="file" accept=".pdf,application/pdf" required /></label>}
      {error && <p role="alert" className="form-feedback">{error}</p>}
      <div className="popup-actions">
        <button type="button" className="button" onClick={close} disabled={busy}>Cancelar</button>
        <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>}
  </Popup>
}

function CharacterCard({ character, changed, remove, openSheet }: {
  character: Character; changed(character: Character): void; remove(id: string): Promise<void>; openSheet(character: Character): void
}) {
  const image = useImage({ source: 'remote', id: character.imageId })
  const [error, setError] = useState('')
  return <article className="cloud-card character-card">
    {image ? <img src={image.src} alt="" /> : <div className="character-placeholder" aria-hidden="true">{character.name.slice(0, 2).toUpperCase()}</div>}
    <h2>{character.name}</h2>
    {character.stats.hp != null && <p className="muted">PG {character.stats.hp}{character.stats.maxHp != null ? ' / ' + character.stats.maxHp : ''}</p>}
    <div className="cloud-actions">
      <button className="button primary" onClick={() => openSheet(character)}>Abrir ficha</button>
      <CharacterEditor character={character} changed={changed} />
      <button className="button danger" onClick={() => {
        if (window.confirm('¿Eliminar a ' + character.name + ' y su ficha PDF?')) {
          void remove(character.id).catch((failure) => setError(messageOf(failure)))
        }
      }}>Eliminar</button>
    </div>
    {error && <p role="alert" className="form-feedback">{error}</p>}
  </article>
}

export function Characters({ characters, changed, remove, openSheet }: {
  characters: Character[]; changed(character: Character): void; remove(id: string): Promise<void>; openSheet(character: Character): void
}) {
  return <section className="cloud-section">
    <div className="cloud-section-title"><h1>Mis personajes</h1><CharacterEditor changed={changed} /></div>
    {!characters.length && <p className="muted">Todavía no agregaste personajes.</p>}
    <div className="cloud-cards">
      {characters.map((character) => <CharacterCard key={character.id} character={character} changed={changed} remove={remove} openSheet={openSheet} />)}
    </div>
  </section>
}
