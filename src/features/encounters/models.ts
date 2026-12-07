import type { Combat, Grid, Token } from '../board/domain/types'
import type { SavedMap } from '../maps/models'

export interface SavedEncounter {
  id: string; name: string; updatedAt: string; mapId: string | null
}
type SavedToken = Pick<Token, 'id' | 'name' | 'faction' | 'speed' | 'movementSpent' | 'sizePx'> & {
  x: number; y: number; imageId: string | null; characterId: string | null; bundledIcon: string | null
}
export interface Encounter extends SavedEncounter {
  revision: number
  map: SavedMap | null
  feetPerPixel: number
  grid: Grid | null
  tokens: SavedToken[]
}
export function fromEncounter(encounter: Encounter): Combat {
  return {
    id: encounter.id, name: encounter.name, feetPerPixel: encounter.map?.feetPerPixel ?? encounter.feetPerPixel, grid: encounter.grid ?? undefined,
    map: encounter.map ? {
      id: encounter.map.id, width: encounter.map.width, height: encounter.map.height,
      asset: { source: 'remote', id: encounter.map.imageId },
    } : null,
    tokens: encounter.tokens.map(({ x, y, imageId, characterId, bundledIcon, id, name, faction, speed, sizePx, movementSpent }) => ({
      id, name, faction, speed, sizePx, movementSpent, position: { x, y }, characterId: characterId ?? undefined,
      portrait: imageId ? { source: 'remote', id: imageId } : bundledIcon ? { source: 'bundled', path: bundledIcon } : undefined,
    })),
  }
}
export function encounterData(combat: Combat) {
  return {
    name: combat.name, mapId: combat.map?.id ?? null, feetPerPixel: combat.feetPerPixel, grid: combat.grid ?? null,
    tokens: combat.tokens.map(({ id, name, faction, speed, sizePx, movementSpent, characterId, portrait, position }) => ({
      id, name, faction, speed, sizePx, movementSpent, characterId: characterId ?? null,
      x: position.x, y: position.y,
      imageId: portrait?.source === 'remote' ? portrait.id : null,
      bundledIcon: portrait?.source === 'bundled' ? portrait.path : null,
    })),
  }
}
