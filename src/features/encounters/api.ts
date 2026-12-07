import { api } from '../../shared/services/api'
import type { Combat } from '../board/domain/types'
import { encounterData } from './models'
import type { Encounter, SavedEncounter } from './models'

export const encounterApi = {
  list: () => api<SavedEncounter[]>('/encounters'),
  get: (id: string) => api<Encounter>('/encounters/' + id),
  create: (draft: Combat) => api<Encounter>('/encounters', {
    method: 'POST', body: JSON.stringify(encounterData(draft)),
  }),
  save: (id: string, draft: Combat, revision: number) => api<{ revision: number }>('/encounters/' + id, {
    method: 'PUT', body: JSON.stringify({ ...encounterData(draft), revision }),
  }),
  remove: (id: string) => api('/encounters/' + id, { method: 'DELETE' }),
  uploadPortrait: (form: FormData) => api<{ id: string }>('/encounters/portraits', { method: 'POST', body: form }),
}
