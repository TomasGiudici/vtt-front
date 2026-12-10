import { defaultFeetPerPixel } from '../board/domain/scale'
import { api } from '../../shared/services/api'
import type { MapDimensions, SavedMap } from './models'

export async function uploadMap(file: File | undefined, name: string, options: { dimensions?: MapDimensions } = {}) {
  const form = new FormData()
  form.set('name', name)
  if (file) form.set('image', file)
  if (options.dimensions) {
    form.set('widthFeet', String(options.dimensions.widthFeet))
    form.set('heightFeet', String(options.dimensions.heightFeet))
  }
  form.set('feetPerPixel', String(defaultFeetPerPixel))
  return api<SavedMap>('/maps', { method: 'POST', body: form })
}

export const mapApi = {
  list: (signal?: AbortSignal) => api<SavedMap[]>('/maps', { signal }),
  change: (id: string, data: { name: string; dimensions?: MapDimensions }) =>
    api<SavedMap>('/maps/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  replaceImage: (id: string, upload: FormData) => api<SavedMap>('/maps/' + id + '/image', { method: 'PUT', body: upload }),
  remove: (id: string) => api('/maps/' + id, { method: 'DELETE' }),
}
