import { distance } from './geometry.ts'
import type { Combat, Point, Token } from './types.ts'

export function canMoveToken(combat: Combat, token: Token): boolean {
  return !combat.access || combat.access.isDm ||
    (token.faction === 'player' && token.ownerId === combat.access.actorId)
}

export function movesFreely(combat: Combat, token: Token, localOverride: boolean): boolean {
  return combat.access ? combat.access.isDm && token.faction === 'player' : localOverride
}

export function remainingMovement(token: Token): number {
  return Math.max(0, token.speed - token.movementSpent)
}

type Footprint = Pick<Token, 'id' | 'sizePx' | 'position'>

export function isOccupied(token: Footprint, position: Point, tokens: readonly Footprint[]): boolean {
  return tokens.some(other => {
    if (other.id === token.id) return false
    const center = other.position
    const radii = (token.sizePx + other.sizePx) / 2
    const tolerance = Math.min(radii * 1e-7, 8 * Number.EPSILON *
      Math.max(radii, Math.abs(position.x), Math.abs(position.y), Math.abs(center.x), Math.abs(center.y)))
    return radii - distance(position, center, 1) > tolerance
  })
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

export function limitBoardDrag(origin: Point, destination: Point, radius: number, edges: { min: Point; max: Point }, footprint: number): Point {
  const clamp = (value: number, min: number, max: number) => {
    const inset = Math.min(footprint, (max - min) / 2)
    return Math.max(min + inset, Math.min(max - inset, value))
  }
  const inside = {
    x: clamp(destination.x, edges.min.x, edges.max.x),
    y: clamp(destination.y, edges.min.y, edges.max.y),
  }
  const limited = limitMovement(origin, inside, radius)
  // A previously saved token outside the board can move in only if it can reach the playable area.
  return limited.x === clamp(limited.x, edges.min.x, edges.max.x) &&
    limited.y === clamp(limited.y, edges.min.y, edges.max.y) ? limited : origin
}

export function exceedsMovement(feet: number, remaining: number): boolean {
  const tolerance = 8 * Number.EPSILON * Math.max(feet, remaining)
  return !Number.isFinite(feet) || feet - remaining > tolerance
}

export function moveToken(token: Token, position: Point, feetPerPixel: number, ignoreLimit: boolean, tokens: readonly Token[] = []): Token {
  const cost = distance(token.position, position, feetPerPixel)
  if (!Number.isFinite(cost) || (position.x === token.position.x && position.y === token.position.y)) return token
  if (isOccupied(token, position, tokens)) return token
  if (ignoreLimit) return { ...token, position }
  if (exceedsMovement(cost, remainingMovement(token))) return token
  return { ...token, position, movementSpent: Math.min(token.speed, token.movementSpent + cost) }
}
