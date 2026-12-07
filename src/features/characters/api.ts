import { api } from '../../shared/services/api'
import type { Character } from './models'

export const characterApi = {
  list: () => api<Character[]>('/characters'),
  save: (data: FormData, id?: string) => api<Character>(id ? '/characters/' + id : '/characters', {
    method: id ? 'PATCH' : 'POST', body: data,
  }),
  remove: (id: string) => api('/characters/' + id, { method: 'DELETE' }),
}
