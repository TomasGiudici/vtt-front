import { api } from '../../shared/services/api'
import type { MapDimensions, SavedMap } from './models'

export async function uploadMap(file: File, name: string, options: { dimensions?: MapDimensions; feetPerPixel?: number } = {}) {
  const form = new FormData()
  form.set('name', name)
  form.set('image', file)
  if (options.dimensions) {
    form.set('widthFeet', String(options.dimensions.widthFeet))
    form.set('heightFeet', String(options.dimensions.heightFeet))
  }
  if (options.feetPerPixel !== undefined) form.set('feetPerPixel', String(options.feetPerPixel))
  return api<SavedMap>('/maps', { method: 'POST', body: form })
}

export const mapApi = {
  list: () => api<SavedMap[]>('/maps'),
  change: (id: string, data: { name: string; dimensions?: MapDimensions }) =>
    api<SavedMap>('/maps/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  replaceImage: (id: string, upload: FormData) => api<SavedMap>('/maps/' + id + '/image', { method: 'PUT', body: upload }),
  remove: (id: string) => api('/maps/' + id, { method: 'DELETE' }),
}
