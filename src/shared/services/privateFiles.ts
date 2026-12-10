import { api, ApiError, auth } from './api'

const cache = new Map<string, { expires: number; download: Promise<Blob> }>()

type PortraitRequest = { resolve(blob: Blob): void; reject(error: unknown): void }
const portraitBatches = new Map<string, Map<string, PortraitRequest[]>>()

export function clearPrivateAssets() {
  cache.clear()
  for (const batch of portraitBatches.values()) {
    for (const listeners of batch.values()) {
      for (const listener of listeners) listener.reject(new ApiError('Tu sesión venció.', 401))
    }
  }
  portraitBatches.clear()
}

async function downloadFile(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { cache: 'no-store', referrerPolicy: 'no-referrer', signal })
  if (!response.ok) throw new ApiError('No se pudo descargar el archivo.', response.status)
  return response.blob()
}

async function downloadSignedFile(userId: string, id: string, signal?: AbortSignal) {
  const { url } = await api<{ url: string }>('/files/' + id + '/url', { expectedUserId: userId, signal })
  return downloadFile(url, signal)
}

const firstImageAttemptMs = 6500
const fallbackImageAttemptMs = 8000

function isTemporaryFailure(error: unknown) {
  return error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError') ||
    (error instanceof ApiError && (error.status >= 500 || error.status === 408 || error.status === 429))
}

async function downloadSinglePortrait(userId: string, id: string) {
  try {
    return await downloadSignedFile(userId, id, AbortSignal.timeout(firstImageAttemptMs))
  } catch (error) {
    if (!isTemporaryFailure(error)) throw error
    return downloadSignedFile(userId, id, AbortSignal.timeout(fallbackImageAttemptMs))
  }
}

async function downloadBatchedPortrait(userId: string, id: string, url: string | undefined, signal: AbortSignal) {
  if (url) {
    try { return await downloadFile(url, signal) } catch {
      // Ask for a fresh, individually signed URL if the batch URL failed.
    }
  }
  return downloadSignedFile(userId, id, AbortSignal.timeout(fallbackImageAttemptMs))
}

async function resolvePortraitLinks(userId: string, entries: [string, PortraitRequest[]][]) {
  const signal = AbortSignal.timeout(firstImageAttemptMs)
  let urls: Record<string, string> | undefined
  try {
    if (entries.length > 1) {
      ({ urls } = await api<{ urls: Record<string, string> }>('/files/portrait-urls', {
        method: 'POST', body: JSON.stringify({ ids: entries.map(([id]) => id) }), expectedUserId: userId, signal,
      }))
    }
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      for (const [, listeners] of entries) for (const listener of listeners) listener.reject(error)
      return
    }
  }
  for (const [id, listeners] of entries) {
    const download = entries.length === 1
      ? downloadSinglePortrait(userId, id)
      : downloadBatchedPortrait(userId, id, urls?.[id], signal)
    for (const listener of listeners) void download.then(listener.resolve, listener.reject)
  }
}

function downloadPortrait(userId: string, id: string): Promise<Blob> {
  let batch = portraitBatches.get(userId)
  if (!batch) {
    const queued = new Map<string, PortraitRequest[]>()
    batch = queued
    portraitBatches.set(userId, queued)
    // Collect portraits mounted together on the board and in the roster.
    setTimeout(() => {
      if (portraitBatches.get(userId) !== queued) return
      portraitBatches.delete(userId)
      const entries = [...queued]
      for (let i = 0; i < entries.length; i += 150) {
        void resolvePortraitLinks(userId, entries.slice(i, i + 150))
      }
    }, 16)
  }

  return new Promise((resolve, reject) => {
    const listeners = batch.get(id) ?? []
    listeners.push({ resolve, reject })
    batch.set(id, listeners)
  })
}

export async function privateFile(id: string, kind?: 'portrait'): Promise<Blob> {
  const { data } = await auth!.auth.getSession()
  if (!data.session) throw new ApiError('Tu sesión venció.', 401)
  const cacheKey = data.session.user.id + '/' + id
  const cached = cache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.download
  const download = kind === 'portrait'
    ? downloadPortrait(data.session.user.id, id)
    : downloadSignedFile(data.session.user.id, id)
  cache.set(cacheKey, { expires: Date.now() + 120_000, download })
  if (cache.size > 12) cache.delete(cache.keys().next().value!)
  try { return await download } catch (error) {
    if (cache.get(cacheKey)?.download === download) cache.delete(cacheKey)
    throw error
  }
}
