import { api } from '../../shared/services/api'
import { privateFile } from '../../shared/services/privateFiles'
import type { PdfValue, Sheet } from './models'

const path = (id: string) => '/characters/' + id + '/sheet'

export const sheetApi = {
  template: () => api<Pick<Sheet, 'fields' | 'values'>>('/characters/sheet-template'),
  templatePdf: () => api<Blob>('/characters/sheet-template/pdf', {}, 'blob'),
  get: (id: string, signal?: AbortSignal) => api<Sheet>(path(id), { signal }),
  replace: (id: string, form: FormData) => api<Sheet>(path(id), { method: 'PUT', body: form }),
  export: (id: string) => api<Blob>(path(id) + '/export', {}, 'blob'),
  save: (id: string, revision: number, edits: Record<string, PdfValue>) =>
    api<{ revision: number }>(path(id), { method: 'PATCH', body: JSON.stringify({ revision, edits }) }),
}

export async function loadSheet(id: string, signal: AbortSignal) {
  const sheet = await sheetApi.get(id, signal)
  signal.throwIfAborted()
  return { sheet, blob: await privateFile(sheet.pdfId) }
}
