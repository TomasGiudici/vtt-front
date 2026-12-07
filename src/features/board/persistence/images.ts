import type { Asset } from '../domain/types'
import { combatRepository } from './combatRepository'
import { useImage as useAssetImage } from '../../../shared/services/useImage'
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

export function useImage(asset?: Asset) {
  return useAssetImage(asset, readLocalImage)
}
