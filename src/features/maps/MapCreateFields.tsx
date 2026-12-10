import { useCallback, useState } from 'react'
import { ImageOff, ImageUp } from 'lucide-react'
import { formImageTypes, useFormImageDrop } from '../../shared/components/useFormImageDrop'
import { MapDimensionFields, readMapDimensions } from './MapDimensionFields'
import '../../shared/styles/form-options.css'

export function readMapDraft(data: FormData) {
  const name = String(data.get('mapName') ?? '').trim()
  const file = data.get('mapImage')
  const image = file instanceof File && file.size ? file : undefined
  if (!name) throw new Error('Ingresá un nombre para el mapa.')
  if (!image && !data.has('mapWithoutImage')) throw new Error('Cargá una imagen o elegí «Sin imagen».')
  return { name, image, dimensions: readMapDimensions(data) }
}

export function MapCreateFields({ disabled }: { disabled: boolean }) {
  const [imageName, setImageName] = useState<string>()
  const [withoutImage, setWithoutImage] = useState(false)
  const selectImage = useCallback((file: File) => {
    setImageName(file.name)
    setWithoutImage(false)
  }, [])
  const { input: imageInput, draggingImage } = useFormImageDrop(selectImage, disabled)

  return <>
    <label className="field"><span>Nombre del mapa</span><input name="mapName" maxLength={100} required disabled={disabled} /></label>
    <input ref={imageInput} name="mapImage" type="file" accept={formImageTypes} hidden aria-label="Archivo de imagen del mapa"
      onChange={event => {
        const file = event.currentTarget.files?.[0]
        if (file) selectImage(file)
        else setImageName(undefined)
      }} />
    {withoutImage && <input type="hidden" name="mapWithoutImage" value="1" />}
    <div className="form-options map-image-options">
      <button type="button" className="button" disabled={disabled} data-selected={!!imageName} aria-pressed={!!imageName}
        data-dragging={draggingImage} onClick={() => imageInput.current?.click()}>
        <ImageUp aria-hidden="true" /><span>Cargar imagen</span>
        {imageName ? <small title={imageName}>{imageName}</small> : <small>o arrastrá una imagen</small>}
      </button>
      <button type="button" className="button" disabled={disabled} data-selected={withoutImage} aria-pressed={withoutImage}
        onClick={() => {
          if (imageInput.current) imageInput.current.value = ''
          setImageName(undefined)
          setWithoutImage(true)
        }}>
        <ImageOff aria-hidden="true" /><span>Sin imagen</span>
      </button>
    </div>
    <MapDimensionFields />
  </>
}
