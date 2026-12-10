import { useEffect, useState } from 'react'
import { privateFile } from './privateFiles'

export async function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export async function inspectImage(file: File) {
  if (!file.type.startsWith('image/')) throw new Error('Elegí un archivo de imagen.')
  const url = URL.createObjectURL(file)
  try {
    const image = await decodeImage(url)
    if (!image.naturalWidth || !image.naturalHeight) throw new Error()
    return { width: image.naturalWidth, height: image.naturalHeight }
  } catch {
    throw new Error('El navegador no pudo abrir esa imagen.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function useScreenImages(keys: readonly string[], source: 'private' | 'portrait' | 'public') {
  const [images, setImages] = useState(new Map<string, string | undefined>())
  const [requests] = useState(() => new Map<string, AbortController>())

  useEffect(() => () => {
    for (const request of requests.values()) request.abort()
    requests.clear()
  }, [requests])

  useEffect(() => {
    const wanted = new Set(keys)
    for (const [key, request] of requests) {
      if (wanted.has(key)) continue
      request.abort()
      requests.delete(key)
      setImages(previous => {
        const next = new Map(previous)
        next.delete(key)
        return next
      })
    }

    for (const key of wanted) {
      if (requests.has(key)) continue
      const request = new AbortController()
      requests.set(key, request)
      const finish = (url?: string) => setImages(previous => new Map(previous).set(key, url))
      const timer = window.setTimeout(() => {
        request.abort()
        finish()
      }, 15_000)
      request.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })

      void (async () => {
        try {
          let url = key
          if (source !== 'public') {
            const blob = await privateFile(key, source === 'portrait' ? 'portrait' : undefined)
            request.signal.throwIfAborted()
            url = URL.createObjectURL(blob)
            request.signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
          }
          await decodeImage(url)
          if (!request.signal.aborted) finish(url)
        } catch {
          if (!request.signal.aborted) {
            request.abort()
            finish()
          }
        } finally {
          window.clearTimeout(timer)
        }
      })()
    }
  })

  return {
    loading: keys.some(key => !images.has(key)),
    missing: keys.some(key => images.has(key) && !images.get(key)),
    urlFor: (key: string) => images.get(key),
  }
}
