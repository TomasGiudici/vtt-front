import type { Asset } from '../domain/types'
import { combatRepository } from './combatRepository'
import { decodeImage } from '../../../shared/services/useImage'
import { privateFile } from '../../../shared/services/privateFiles'
export { inspectImage } from '../../../shared/services/useImage'

const activeImages = new Map<string, Blob>()

export function registerImage(file: File): Asset {
  const id = crypto.randomUUID()
  activeImages.set(id, file)
  return { source: 'local', id }
}

export function pendingImages() {
  return new Map(activeImages)
}

export function releaseImages(saved: ReadonlyMap<string, Blob>) {
  for (const id of saved.keys()) activeImages.delete(id)
}

async function readLocalImage(id: string) {
  return activeImages.get(id) ?? await combatRepository.readImage(id)
}

export function boardImageKey(asset: Asset) {
  return asset.source + '/' + (asset.source === 'bundled' ? asset.path : asset.id)
}

export async function loadBoardImage(asset: Asset, portrait: boolean, signal: AbortSignal) {
  if (asset.source === 'bundled') return decodeImage(import.meta.env.BASE_URL + asset.path)
  const blob = asset.source === 'local' ? await readLocalImage(asset.id)
    : await privateFile(asset.id, portrait ? 'portrait' : undefined)
  signal.throwIfAborted()
  if (!blob) throw new Error('Imagen no disponible.')
  const url = URL.createObjectURL(blob)
  const release = () => URL.revokeObjectURL(url)
  signal.addEventListener('abort', release, { once: true })
  try {
    return await decodeImage(url)
  } catch (error) {
    signal.removeEventListener('abort', release)
    release()
    throw error
  }
}
