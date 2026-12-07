import type { Combat } from '../domain/types'
import { migrateCombat } from '../domain/migrateCombat'

export interface CombatRepository {
  read(): Promise<Combat | undefined>
  save(combat: Combat, images: ReadonlyMap<string, Blob>): Promise<void>
  readImage(id: string): Promise<Blob | undefined>
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function finished(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('Se interrumpió el guardado.'))
  })
}

let database: Promise<IDBDatabase> | undefined

function open() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('cielo-gris-vtt', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('combats')
      request.result.createObjectStore('images')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error: unknown) => {
    database = undefined
    throw error
  })
  return database
}

export const combatRepository: CombatRepository = {
  async read() {
    const db = await open()
    const saved = await result<Parameters<typeof migrateCombat>[0] | undefined>(
      db.transaction('combats').objectStore('combats').get('active'),
    )
    return saved && migrateCombat(saved)
  },
  async readImage(id) {
    const db = await open()
    return result(db.transaction('images').objectStore('images').get(id))
  },
  async save(combat, images) {
    const db = await open()
    const tx = db.transaction(['combats', 'images'], 'readwrite')
    const done = finished(tx)
    const store = tx.objectStore('images')
    const retained = new Set<string>()
    for (const asset of [combat.map?.asset, ...combat.tokens.map((token) => token.portrait)]) {
      if (asset?.source === 'local') retained.add(asset.id)
    }
    tx.objectStore('combats').put(combat, 'active')
    for (const [id, blob] of images) {
      if (retained.has(id)) store.put(blob, id)
    }
    const keys = store.getAllKeys()
    keys.onsuccess = () => {
      for (const key of keys.result) {
        if (typeof key === 'string' && !retained.has(key)) store.delete(key)
      }
    }
    await done
  },
}
