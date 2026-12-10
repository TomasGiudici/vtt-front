import { characterApi } from './api'
import { useState } from 'react'
import { useScreenImages } from '../../shared/services/useImage'
import { LoadingScreen } from '../../shared/components/LoadingScreen'
import { Popup } from '../../shared/components/Controls'
import { messageOf } from '../../shared/services/api'
import type { Character } from './models'
import { CharacterCreate } from './CharacterCreate'

function CharacterEditor({ character, changed }: { character: Character; changed(character: Character): void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <Popup title="Editar personaje" anchor={(open) =>
    <button className="button" onClick={() => { setError(''); open() }}>
      Editar
    </button>}>
    {(close) => <form onSubmit={async (event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const image = data.get('image')
      if (image instanceof File && image.size === 0) data.delete('image')
      setBusy(true)
      setError('')
      try {
        const saved = await characterApi.save(data, character.id)
        changed(saved)
        close()
      } catch (failure) { setError(messageOf(failure)) }
      finally { setBusy(false) }
    }}>
      <label className="field"><span>Nombre</span><input name="name" defaultValue={character.name} maxLength={100} required /></label>
      <label className="field"><span>Cambiar imagen</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" /></label>
      {error && <p role="alert" className="form-feedback">{error}</p>}
      <div className="popup-actions">
        <button type="button" className="button" onClick={close} disabled={busy}>Cancelar</button>
        <button type="submit" className="button primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>}
  </Popup>
}

export function CharacterActions({ character, changed, remove }: {
  character: Character; changed(character: Character): void; remove(id: string): Promise<void>
}) {
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function deleteCharacter() {
    if (!window.confirm('¿Eliminar a ' + character.name + ' y su ficha PDF?')) return
    setError('')
    setDeleting(true)
    try { await remove(character.id) }
    catch (failure) { setError(messageOf(failure)); setDeleting(false) }
  }

  return <>
    <CharacterEditor character={character} changed={changed} />
    <button type="button" className="button danger" disabled={deleting} onClick={() => void deleteCharacter()}>
      {deleting ? 'Eliminando.' : 'Eliminar personaje'}
    </button>
    {error && <p role="alert" className="form-feedback">{error}</p>}
  </>
}

function CharacterCard({ character, image, openSheet }: { character: Character; image?: string; openSheet(character: Character): void }) {
  return <button type="button" className="character-card" onClick={() => openSheet(character)}>
    {image && <img src={image} alt="" />}
    <span className="character-name">{character.name}</span>
  </button>
}

export function Characters({ characters, changed, openSheet }: {
  characters: Character[]; changed(character: Character): void; openSheet(character: Character): void
}) {
  const { loading, missing, urlFor } = useScreenImages(characters.map(({ imageId }) => imageId), 'portrait')
  if (loading) return <LoadingScreen label="Cargando personajes." />

  return <section className="cloud-section">
    <div className="cloud-section-title"><h1>Mis personajes</h1><CharacterCreate changed={changed} /></div>
    {!characters.length && <p className="muted">Todavía no agregaste personajes.</p>}
    {missing && <p className="muted" role="status">Algunas imágenes no se pudieron cargar.</p>}
    <div className="cloud-cards character-gallery">
      {characters.map((character) => <CharacterCard key={character.id} character={character} image={urlFor(character.imageId)} openSheet={openSheet} />)}
    </div>
  </section>
}
