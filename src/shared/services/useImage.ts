import { useEffect, useState } from 'react'
import type { Asset } from './asset'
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

export function useImage(asset?: Asset, readLocal?: (id: string) => Promise<Blob | undefined>) {
  const key = asset?.source === 'bundled' ? asset.path : asset?.id
  const [loaded, setLoaded] = useState<{ key: string; image: HTMLImageElement }>()
  useEffect(() => {
    if (!key) return
    let cancelled = false
    let objectUrl: string | undefined
    void (async () => {
      try {
        const blob = asset?.source === 'local' ? await readLocal?.(key)
          : asset?.source === 'remote' ? await privateFile(key) : undefined
        if (cancelled) return
        if (asset?.source === 'local' && !blob) return
        if (blob) objectUrl = URL.createObjectURL(blob)
        const image = await decodeImage(objectUrl ?? import.meta.env.BASE_URL + key)
        if (!cancelled) setLoaded({ key, image })
      } catch {
        // The board and token renderer provide their own fallbacks.
      }
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [key, asset?.source, readLocal])
  return loaded && loaded.key === key ? loaded.image : undefined
}
