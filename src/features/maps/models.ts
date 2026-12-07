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
  imageId: string
  width: number
  height: number
  feetPerPixel: number
  grid: Grid | null
}
