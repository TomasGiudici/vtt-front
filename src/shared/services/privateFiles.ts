import { api, ApiError, auth } from './api'

const cache = new Map<string, { expires: number; download: Promise<Blob> }>()

export function clearPrivateAssets() { cache.clear() }

export async function privateFile(id: string): Promise<Blob> {
  const { data } = await auth!.auth.getSession()
  if (!data.session) throw new ApiError('Tu sesión venció.', 401)
  const cacheKey = data.session.user.id + '/' + id
  const cached = cache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.download
  const download = api<{ url: string }>('/files/' + id + '/url').then(async ({ url: signed }) => {
    const response = await fetch(signed, { cache: 'no-store', referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new ApiError('No se pudo descargar el archivo.', response.status)
    return response.blob()
  })
  cache.set(cacheKey, { expires: Date.now() + 120_000, download })
  if (cache.size > 12) cache.delete(cache.keys().next().value!)
  try { return await download } catch (error) {
    if (cache.get(cacheKey)?.download === download) cache.delete(cacheKey)
    throw error
  }
}
