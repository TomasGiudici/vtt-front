import type { Point } from './types.ts'

export type Camera = Point & { scale: number }

export function toMapPoint(screen: Point, camera: Camera): Point {
  return { x: (screen.x - camera.x) / camera.scale, y: (screen.y - camera.y) / camera.scale }
}

export function distance(from: Point, to: Point, feetPerPixel: number): number {
  return Math.hypot(to.x - from.x, to.y - from.y) * feetPerPixel
}

const distanceFormat = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

export function formatDistance(feet: number): string {
  return distanceFormat.format(feet) + ' pies'
}
