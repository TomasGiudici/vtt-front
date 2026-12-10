import { api } from '../../shared/services/api'
import type { Combat } from '../board/domain/types'
import { encounterData } from './models'
import type { Encounter, SavedEncounter } from './models'

export const encounterApi = {
  users: (signal?: AbortSignal) => api<{ id: string; email: string }[]>('/users', { signal }),
  list: (signal?: AbortSignal) => api<SavedEncounter[]>('/encounters', { signal }),
  get: (id: string, signal?: AbortSignal) => api<Encounter>('/encounters/' + id, { signal }),
  create: (draft: Combat, playerIds: string[]) => api<Encounter>('/encounters', {
    method: 'POST', body: JSON.stringify({ ...encounterData(draft), playerIds }),
  }),
  save: (id: string, draft: Combat, revision: number) => api<{ revision: number }>('/encounters/' + id, {
    method: 'PUT', body: JSON.stringify({ ...encounterData(draft), revision }),
  }),
  remove: (id: string) => api('/encounters/' + id, { method: 'DELETE' }),
  uploadPortrait: (form: FormData) => api<{ id: string }>('/encounters/portraits', { method: 'POST', body: form }),
}
