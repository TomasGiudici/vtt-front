export type Point = { x: number; y: number }
export type Faction = 'player' | 'ally' | 'enemy'
export type Tool = 'select' | 'measure' | 'calibrate'
import type { Asset } from '../../../shared/services/asset'
export type { Asset } from '../../../shared/services/asset'
export interface Grid { visible: boolean; sizePx: number }

export interface BoardMap {
  id?: string
  asset: Asset
  width: number
  height: number
}

export interface Token {
  characterId?: string
  id: string
  name: string
  faction: Faction
  portrait?: Asset
  speed: number
  sizePx: number
  position: Point
  movementSpent: number
}

export interface Combat {
  id: string
  name: string
  map: BoardMap | null
  feetPerPixel: number
  grid?: Grid
  tokens: Token[]
}

