import { defaultFeetPerPixel } from '../board/domain/scale'
import type { BoardMap } from '../board/domain/types'
import type { Grid } from '../board/domain/types'

export interface MapDimensions {
  widthFeet: number
  heightFeet: number
}

export function mapDimensions({ width, height }: { width: number; height: number }, feetPerPixel: number): MapDimensions {
  return { widthFeet: width * feetPerPixel, heightFeet: height * feetPerPixel }
}

export interface SavedMap {
  id: string
  name: string
  imageId: string | null
  width: number
  height: number
  feetPerPixel: number
  grid: Grid | null
}

export function mapAsset(map: SavedMap): BoardMap {
  const ratio = map.feetPerPixel / defaultFeetPerPixel
  return {
    id: map.id, width: map.width * ratio, height: map.height * ratio,
    asset: map.imageId ? { source: 'remote', id: map.imageId } : undefined,
  }
}

export function mapGrid(map: SavedMap): Grid | undefined {
  if (map.grid) return { ...map.grid, sizePx: Math.min(600, Math.max(8, map.grid.sizePx * (map.feetPerPixel / defaultFeetPerPixel))) }
}
