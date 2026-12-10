import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Camera } from '../domain/geometry'
import type { BoardMap, Point } from '../domain/types'

function fit(view: { width: number; height: number }, map: BoardMap | null): Camera {
  const width = map?.width ?? 1536
  const height = map?.height ?? 1024
  const marginX = view.width > 500 ? 56 : 28
  const scale = Math.max(0.02, Math.min((view.width - marginX * 2) / width, (view.height - 72) / height))
  return { x: (view.width - width * scale) / 2, y: (view.height - height * scale) / 2, scale }
}

export function useBoardCamera(map: BoardMap | null) {
  const host = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ width: 0, height: 0 })
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 })
  const pan = useRef<{ pointer: Point; camera: Camera; pointerId: number; dragged: boolean } | null>(null)

  useLayoutEffect(() => {
    if (!host.current) return
    const update = () => {
      const rect = host.current!.getBoundingClientRect()
      setView({ width: Math.floor(rect.width), height: Math.floor(rect.height) })
    }
    const observer = new ResizeObserver(update)
    observer.observe(host.current)
    update()
    return () => observer.disconnect()
  }, [])

  const mapKey = JSON.stringify(map)
  const lastFit = useRef<{ mapKey: string; view: typeof view } | null>(null)
  const fitted = useMemo(() => fit(view, map), [view, map])
  useLayoutEffect(() => {
    if (!view.width || !view.height) return
    const previous = lastFit.current
    lastFit.current = { mapKey, view }
    if (!previous || previous.mapKey !== mapKey) {
      setCamera(fitted)
      return
    }

    // Keep the same map point at the center when the panel changes the viewport.
    const dx = (view.width - previous.view.width) / 2
    const dy = (view.height - previous.view.height) / 2
    if (!dx && !dy) return
    if (pan.current) {
      pan.current.camera = { ...pan.current.camera, x: pan.current.camera.x + dx, y: pan.current.camera.y + dy }
    }
    setCamera(current => ({ ...current, x: current.x + dx, y: current.y + dy }))
  }, [fitted, mapKey, view])

  function zoom(multiplier: number, cursor: Point = { x: view.width / 2, y: view.height / 2 }) {
    setCamera((previous) => {
      const scale = Math.max(Math.min(0.08, fitted.scale), Math.min(4, previous.scale * multiplier))
      const ratio = scale / previous.scale
      return { x: cursor.x - (cursor.x - previous.x) * ratio, y: cursor.y - (cursor.y - previous.y) * ratio, scale }
    })
  }

  function stopPan(pointerId: number) {
    const start = pan.current
    if (!start || start.pointerId !== pointerId) return false
    pan.current = null
    return !start.dragged
  }

  function startPan(pointer: Point, pointerId: number) {
    if (pan.current) return
    pan.current = { pointer, camera, pointerId, dragged: false }
  }

  function movePan(cursor: Point, pointerId: number) {
    const start = pan.current
    if (!start || start.pointerId !== pointerId) return false
    const dx = cursor.x - start.pointer.x
    const dy = cursor.y - start.pointer.y
    if (!start.dragged) {
      if (Math.hypot(dx, dy) < 3) return true
      start.dragged = true
    }
    setCamera({ ...start.camera, x: start.camera.x + dx, y: start.camera.y + dy })
    return true
  }

  return { host, view, camera, fitted, zoom, startPan, movePan, stopPan, resetCamera: () => setCamera(fitted) }
}
