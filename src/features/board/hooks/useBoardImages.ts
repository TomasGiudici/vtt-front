import { useEffect, useRef, useState } from 'react'
import type { Asset, Combat } from '../domain/types'
import { boardImageKey, loadBoardImage } from '../persistence/images'

const loadTimeoutMs = 15_000

export function useBoardImages(combat: Combat, ready: boolean) {
  const [results, setResults] = useState(new Map<string, HTMLImageElement | undefined>())
  const [hasOpened, setHasOpened] = useState(false)
  const requests = useRef(new Map<string, AbortController>())

  const assets = new Map<string, { asset: Asset; portrait: boolean }>()
  if (ready) {
    for (const { portrait } of combat.tokens) {
      if (portrait) assets.set(boardImageKey(portrait), { asset: portrait, portrait: true })
    }
    if (combat.map?.asset) assets.set(boardImageKey(combat.map.asset), { asset: combat.map.asset, portrait: false })
  }
  const settled = ready && [...assets.keys()].every(key => results.has(key))

  useEffect(() => {
    if (settled) setHasOpened(true)
  }, [settled])

  useEffect(() => {
    const active = requests.current
    return () => {
      for (const request of active.values()) request.abort()
      active.clear()
    }
  }, [])

  useEffect(() => {
    const active = requests.current
    for (const [key, request] of active) {
      if (assets.has(key)) continue
      request.abort()
      active.delete(key)
      setResults(previous => {
        const next = new Map(previous)
        next.delete(key)
        return next
      })
    }

    for (const [key, { asset, portrait }] of assets) {
      if (active.has(key)) continue
      const request = new AbortController()
      active.set(key, request)
      const finish = (image?: HTMLImageElement) => {
        if (request.signal.aborted) return
        setResults(previous => new Map(previous).set(key, image))
      }
      const timer = window.setTimeout(() => {
        finish()
        request.abort()
      }, loadTimeoutMs)
      request.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
      void loadBoardImage(asset, portrait, request.signal).then(finish, () => finish())
        .finally(() => window.clearTimeout(timer))
    }
  })

  return {
    loading: !ready || (!hasOpened && !settled),
    missingImages: [...assets.keys()].filter(key => results.has(key) && !results.get(key)).length,
    imageFor: (asset?: Asset) => asset && results.get(boardImageKey(asset)),
  }
}
