import { distance } from './geometry.ts'
import type { Point, Token } from './types.ts'

export function remainingMovement(token: Token): number {
  return Math.max(0, token.speed - token.movementSpent)
}

export function limitMovement(origin: Point, destination: Point, radius: number): Point {
  const length = distance(origin, destination, 1)
  if (length <= radius) return destination
  if (radius === 0 || !Number.isFinite(length)) return origin
  const ratio = radius / length
  return {
    x: origin.x + (destination.x - origin.x) * ratio,
    y: origin.y + (destination.y - origin.y) * ratio,
  }
}

export function exceedsMovement(feet: number, remaining: number): boolean {
  const tolerance = 8 * Number.EPSILON * Math.max(feet, remaining)
  return !Number.isFinite(feet) || feet - remaining > tolerance
}

export function moveToken(token: Token, position: Point, feetPerPixel: number, ignoreLimit: boolean): Token {
  const cost = distance(token.position, position, feetPerPixel)
  if (!Number.isFinite(cost) || (position.x === token.position.x && position.y === token.position.y)) return token
  if (ignoreLimit) return { ...token, position }
  if (exceedsMovement(cost, remainingMovement(token))) return token
  return { ...token, position, movementSpent: Math.min(token.speed, token.movementSpent + cost) }
}
