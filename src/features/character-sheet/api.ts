import { api } from '../../shared/services/api'
import type { PdfValue, Sheet } from './models'

const path = (id: string) => '/characters/' + id + '/sheet'

export const sheetApi = {
  get: (id: string) => api<Sheet>(path(id)),
  replace: (id: string, form: FormData) => api<Sheet>(path(id), { method: 'PUT', body: form }),
  export: (id: string) => api<Blob>(path(id) + '/export', {}, 'blob'),
  save: (id: string, revision: number, edits: Record<string, PdfValue>) =>
    api<{ revision: number }>(path(id), { method: 'PATCH', body: JSON.stringify({ revision, edits }) }),
}
